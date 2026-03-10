-- Phase 2: data isolation by organization
-- Adds organization_id to business tables and enforces org-scoped RLS.

DO $$
DECLARE
  v_default_org_id UUID;
BEGIN
  SELECT id INTO v_default_org_id
  FROM public.organizations
  WHERE slug = 'default'
  LIMIT 1;

  IF v_default_org_id IS NULL THEN
    RAISE EXCEPTION 'Default organization not found. Run phase 1 migration first.';
  END IF;
END;
$$;

ALTER TABLE public.oficios
ADD COLUMN organization_id UUID;

UPDATE public.oficios o
SET organization_id = COALESCE(
  (
    SELECT p.current_organization_id
    FROM public.profiles p
    WHERE p.user_id = o.created_by
    LIMIT 1
  ),
  (
    SELECT id FROM public.organizations WHERE slug = 'default' LIMIT 1
  )
)
WHERE o.organization_id IS NULL;

ALTER TABLE public.oficios
ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE public.oficios
ADD CONSTRAINT oficios_organization_id_fkey
FOREIGN KEY (organization_id)
REFERENCES public.organizations(id)
ON DELETE RESTRICT;

CREATE INDEX idx_oficios_organization_id ON public.oficios(organization_id);
CREATE INDEX idx_oficios_organization_id_data_criacao ON public.oficios(organization_id, data_criacao DESC);

CREATE OR REPLACE FUNCTION public.set_oficio_organization_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_default_org_id UUID;
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.created_by IS NOT NULL THEN
    NEW.organization_id := public.get_user_current_org_id(NEW.created_by);
  END IF;

  IF NEW.organization_id IS NULL THEN
    NEW.organization_id := public.get_user_current_org_id(auth.uid());
  END IF;

  IF NEW.organization_id IS NULL THEN
    SELECT id INTO v_default_org_id
    FROM public.organizations
    WHERE slug = 'default'
    LIMIT 1;

    NEW.organization_id := v_default_org_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_oficio_organization_id_before_insert ON public.oficios;
CREATE TRIGGER set_oficio_organization_id_before_insert
BEFORE INSERT ON public.oficios
FOR EACH ROW
EXECUTE FUNCTION public.set_oficio_organization_id();

ALTER TABLE public.configuracoes_ia
ADD COLUMN organization_id UUID;

UPDATE public.configuracoes_ia c
SET organization_id = (
  SELECT id FROM public.organizations WHERE slug = 'default' LIMIT 1
)
WHERE c.organization_id IS NULL;

ALTER TABLE public.configuracoes_ia
ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE public.configuracoes_ia
ADD CONSTRAINT configuracoes_ia_organization_id_fkey
FOREIGN KEY (organization_id)
REFERENCES public.organizations(id)
ON DELETE CASCADE;

ALTER TABLE public.configuracoes_ia
DROP CONSTRAINT IF EXISTS configuracoes_ia_chave_key;

ALTER TABLE public.configuracoes_ia
ADD CONSTRAINT configuracoes_ia_org_chave_key UNIQUE (organization_id, chave);

CREATE INDEX idx_configuracoes_ia_organization_id ON public.configuracoes_ia(organization_id);

CREATE OR REPLACE FUNCTION public.set_configuracao_ia_organization_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_default_org_id UUID;
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  NEW.organization_id := public.get_user_current_org_id(auth.uid());

  IF NEW.organization_id IS NULL THEN
    SELECT id INTO v_default_org_id
    FROM public.organizations
    WHERE slug = 'default'
    LIMIT 1;

    NEW.organization_id := v_default_org_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_configuracao_ia_organization_id_before_insert ON public.configuracoes_ia;
CREATE TRIGGER set_configuracao_ia_organization_id_before_insert
BEFORE INSERT ON public.configuracoes_ia
FOR EACH ROW
EXECUTE FUNCTION public.set_configuracao_ia_organization_id();

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'oficios'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.oficios', pol.policyname);
  END LOOP;
END;
$$;

CREATE POLICY "Users can view oficios from current organization"
ON public.oficios
FOR SELECT
TO authenticated
USING (
  organization_id = public.get_user_current_org_id(auth.uid())
);

CREATE POLICY "No direct inserts allowed"
ON public.oficios
FOR INSERT
TO authenticated
WITH CHECK (false);

CREATE POLICY "No updates allowed"
ON public.oficios
FOR UPDATE
TO authenticated
USING (false);

CREATE POLICY "No deletes allowed"
ON public.oficios
FOR DELETE
TO authenticated
USING (false);

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'configuracoes_ia'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.configuracoes_ia', pol.policyname);
  END LOOP;
END;
$$;

CREATE POLICY "Users can read IA config from current organization"
ON public.configuracoes_ia
FOR SELECT
TO authenticated
USING (
  organization_id = public.get_user_current_org_id(auth.uid())
);

CREATE POLICY "Org admins can insert IA config"
ON public.configuracoes_ia
FOR INSERT
TO authenticated
WITH CHECK (
  organization_id = public.get_user_current_org_id(auth.uid())
  AND public.has_org_role(auth.uid(), organization_id, 'admin')
);

CREATE POLICY "Org admins can update IA config"
ON public.configuracoes_ia
FOR UPDATE
TO authenticated
USING (
  organization_id = public.get_user_current_org_id(auth.uid())
  AND public.has_org_role(auth.uid(), organization_id, 'admin')
)
WITH CHECK (
  organization_id = public.get_user_current_org_id(auth.uid())
  AND public.has_org_role(auth.uid(), organization_id, 'admin')
);

CREATE OR REPLACE FUNCTION public.set_current_organization(p_organization_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = p_organization_id
      AND om.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'User is not a member of this organization';
  END IF;

  UPDATE public.profiles
  SET current_organization_id = p_organization_id
  WHERE user_id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_current_organization(UUID) TO authenticated;