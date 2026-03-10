-- Multi-tenant foundation (phase 1)
-- Adds organizations, memberships, counter seed helpers, and provisioning functions.

CREATE TYPE public.org_member_role AS ENUM ('admin', 'member');

CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial', 'paid')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled')),
  trial_oficio_limit INTEGER NOT NULL DEFAULT 3 CHECK (trial_oficio_limit >= 0),
  trial_ends_at TIMESTAMP WITH TIME ZONE,
  stripe_customer_id TEXT UNIQUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TRIGGER update_organizations_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.org_member_role NOT NULL DEFAULT 'member',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX idx_organization_members_user_id ON public.organization_members(user_id);
CREATE INDEX idx_organization_members_org_id ON public.organization_members(organization_id);

CREATE TABLE public.org_oficio_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ano INTEGER NOT NULL CHECK (ano >= 2000),
  next_numero INTEGER NOT NULL DEFAULT 1 CHECK (next_numero >= 1),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (organization_id, ano)
);

CREATE INDEX idx_org_oficio_counters_org_ano ON public.org_oficio_counters(organization_id, ano);

CREATE TRIGGER update_org_oficio_counters_updated_at
BEFORE UPDATE ON public.org_oficio_counters
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.profiles
ADD COLUMN current_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_oficio_counters ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_org_role(_user_id UUID, _organization_id UUID, _role public.org_member_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.user_id = _user_id
      AND om.organization_id = _organization_id
      AND om.role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.get_user_current_org_id(_user_id UUID DEFAULT auth.uid())
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
BEGIN
  IF _user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT p.current_organization_id
  INTO v_org_id
  FROM public.profiles p
  WHERE p.user_id = _user_id
  LIMIT 1;

  IF v_org_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.organization_members om
      WHERE om.organization_id = v_org_id
        AND om.user_id = _user_id
    ) THEN
      RETURN v_org_id;
    END IF;
  END IF;

  SELECT om.organization_id
  INTO v_org_id
  FROM public.organization_members om
  WHERE om.user_id = _user_id
  ORDER BY om.created_at ASC
  LIMIT 1;

  RETURN v_org_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_organization(
  p_name TEXT,
  p_slug TEXT,
  p_owner_user_id UUID,
  p_plan TEXT DEFAULT 'trial',
  p_trial_oficio_limit INTEGER DEFAULT 3,
  p_trial_days INTEGER DEFAULT 14
)
RETURNS TABLE (organization_id UUID, organization_slug TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_slug TEXT;
  v_trial_ends_at TIMESTAMP WITH TIME ZONE;
  v_is_allowed BOOLEAN;
BEGIN
  v_is_allowed := (auth.role() = 'service_role')
                  OR COALESCE(public.has_role(auth.uid(), 'admin'), false);

  IF NOT v_is_allowed THEN
    RAISE EXCEPTION 'Not authorized to create organization';
  END IF;

  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RAISE EXCEPTION 'Organization name is required';
  END IF;

  IF p_slug IS NULL OR btrim(p_slug) = '' THEN
    RAISE EXCEPTION 'Organization slug is required';
  END IF;

  IF p_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Owner user is required';
  END IF;

  IF p_plan NOT IN ('trial', 'paid') THEN
    RAISE EXCEPTION 'Invalid plan';
  END IF;

  IF p_trial_oficio_limit < 0 THEN
    RAISE EXCEPTION 'Invalid trial limit';
  END IF;

  IF p_plan = 'trial' THEN
    v_trial_ends_at := now() + make_interval(days => GREATEST(p_trial_days, 0));
  ELSE
    v_trial_ends_at := NULL;
  END IF;

  v_slug := lower(regexp_replace(btrim(p_slug), '[^a-z0-9-]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);

  IF v_slug = '' THEN
    RAISE EXCEPTION 'Organization slug is invalid';
  END IF;

  INSERT INTO public.organizations (
    name,
    slug,
    plan,
    trial_oficio_limit,
    trial_ends_at,
    created_by
  ) VALUES (
    btrim(p_name),
    v_slug,
    p_plan,
    p_trial_oficio_limit,
    v_trial_ends_at,
    p_owner_user_id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (v_org_id, p_owner_user_id, 'admin')
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.profiles
  SET current_organization_id = v_org_id
  WHERE user_id = p_owner_user_id
    AND current_organization_id IS NULL;

  organization_id := v_org_id;
  organization_slug := v_slug;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_member_to_organization(
  p_organization_id UUID,
  p_user_id UUID,
  p_role public.org_member_role DEFAULT 'member'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_allowed BOOLEAN;
BEGIN
  v_is_allowed := (auth.role() = 'service_role')
                  OR COALESCE(public.has_role(auth.uid(), 'admin'), false)
                  OR COALESCE(public.has_org_role(auth.uid(), p_organization_id, 'admin'), false);

  IF NOT v_is_allowed THEN
    RAISE EXCEPTION 'Not authorized to add organization member';
  END IF;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (p_organization_id, p_user_id, p_role)
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.profiles
  SET current_organization_id = p_organization_id
  WHERE user_id = p_user_id
    AND current_organization_id IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_org_next_oficio_number(
  p_organization_id UUID,
  p_ano INTEGER,
  p_next_number INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_allowed BOOLEAN;
BEGIN
  v_is_allowed := (auth.role() = 'service_role')
                  OR COALESCE(public.has_role(auth.uid(), 'admin'), false)
                  OR COALESCE(public.has_org_role(auth.uid(), p_organization_id, 'admin'), false);

  IF NOT v_is_allowed THEN
    RAISE EXCEPTION 'Not authorized to set counter';
  END IF;

  IF p_ano < 2000 THEN
    RAISE EXCEPTION 'Invalid year';
  END IF;

  IF p_next_number < 1 THEN
    RAISE EXCEPTION 'Invalid next number';
  END IF;

  INSERT INTO public.org_oficio_counters (organization_id, ano, next_numero)
  VALUES (p_organization_id, p_ano, p_next_number)
  ON CONFLICT (organization_id, ano)
  DO UPDATE SET next_numero = EXCLUDED.next_numero;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_default_org_for_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_default_org_id UUID;
BEGIN
  IF NEW.current_organization_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_default_org_id
  FROM public.organizations
  WHERE slug = 'default'
  LIMIT 1;

  IF v_default_org_id IS NOT NULL THEN
    NEW.current_organization_id := v_default_org_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_profile_org_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.current_organization_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = NEW.current_organization_id
      AND om.user_id = NEW.user_id
  ) THEN
    RETURN NEW;
  END IF;

  NEW.current_organization_id := public.get_user_current_org_id(NEW.user_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_default_org_on_profile_insert ON public.profiles;
CREATE TRIGGER set_default_org_on_profile_insert
BEFORE INSERT ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_default_org_for_profile();

DROP TRIGGER IF EXISTS ensure_profile_org_membership_on_write ON public.profiles;
CREATE TRIGGER ensure_profile_org_membership_on_write
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.ensure_profile_org_membership();

CREATE OR REPLACE FUNCTION public.handle_new_user_default_org_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_default_org_id UUID;
BEGIN
  SELECT id INTO v_default_org_id
  FROM public.organizations
  WHERE slug = 'default'
  LIMIT 1;

  IF v_default_org_id IS NOT NULL THEN
    INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (v_default_org_id, NEW.id, 'member')
    ON CONFLICT (organization_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_default_org_member ON auth.users;
CREATE TRIGGER on_auth_user_created_default_org_member
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user_default_org_member();

INSERT INTO public.organizations (name, slug, plan, status, trial_oficio_limit, trial_ends_at)
VALUES ('Default Organization', 'default', 'paid', 'active', 3, NULL)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.organization_members (organization_id, user_id, role)
SELECT
  o.id,
  u.id,
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = u.id
        AND ur.role = 'admin'
    ) THEN 'admin'::public.org_member_role
    ELSE 'member'::public.org_member_role
  END
FROM auth.users u
JOIN public.organizations o ON o.slug = 'default'
ON CONFLICT (organization_id, user_id) DO NOTHING;

UPDATE public.profiles p
SET current_organization_id = o.id
FROM public.organizations o
WHERE o.slug = 'default'
  AND p.current_organization_id IS NULL;

CREATE POLICY "Members can view their organizations"
ON public.organizations
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = organizations.id
      AND om.user_id = auth.uid()
  )
);

CREATE POLICY "Users can view own org memberships"
ON public.organization_members
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR user_id = auth.uid()
  OR public.has_org_role(auth.uid(), organization_id, 'admin')
);

CREATE POLICY "Users can view oficio counters for own organizations"
ON public.org_oficio_counters
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = org_oficio_counters.organization_id
      AND om.user_id = auth.uid()
  )
);

GRANT EXECUTE ON FUNCTION public.has_org_role(UUID, UUID, public.org_member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_current_org_id(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_organization(TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_member_to_organization(UUID, UUID, public.org_member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_org_next_oficio_number(UUID, INTEGER, INTEGER) TO authenticated;