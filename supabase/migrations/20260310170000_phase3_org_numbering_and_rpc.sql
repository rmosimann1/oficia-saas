-- Phase 3: numbering per organization/year and RPC alignment

ALTER TABLE public.oficios
DROP CONSTRAINT IF EXISTS unique_numero_ano;

ALTER TABLE public.oficios
ADD CONSTRAINT unique_org_numero_ano UNIQUE (organization_id, numero, ano);

INSERT INTO public.org_oficio_counters (organization_id, ano, next_numero)
SELECT
  o.organization_id,
  o.ano,
  COALESCE(MAX(o.numero), 0) + 1 AS next_numero
FROM public.oficios o
GROUP BY o.organization_id, o.ano
ON CONFLICT (organization_id, ano)
DO UPDATE
SET next_numero = GREATEST(public.org_oficio_counters.next_numero, EXCLUDED.next_numero);

CREATE OR REPLACE FUNCTION public.get_next_oficio_number(p_organization_id UUID, p_ano INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next INTEGER;
BEGIN
  IF p_organization_id IS NULL THEN
    RAISE EXCEPTION 'Organization is required';
  END IF;

  IF p_ano < 2000 THEN
    RAISE EXCEPTION 'Invalid year';
  END IF;

  INSERT INTO public.org_oficio_counters (organization_id, ano, next_numero)
  VALUES (p_organization_id, p_ano, 1)
  ON CONFLICT (organization_id, ano) DO NOTHING;

  UPDATE public.org_oficio_counters
  SET next_numero = next_numero + 1
  WHERE organization_id = p_organization_id
    AND ano = p_ano
  RETURNING next_numero - 1 INTO v_next;

  RETURN v_next;
END;
$$;

CREATE OR REPLACE FUNCTION public.criar_oficio(
  p_tema TEXT,
  p_destinatario TEXT,
  p_remetente TEXT,
  p_meio_envio meio_envio,
  p_texto_final TEXT,
  p_documento_url TEXT DEFAULT NULL,
  p_assunto TEXT DEFAULT ''
)
RETURNS TABLE (
  id UUID,
  numero INTEGER,
  ano INTEGER,
  numero_formatado TEXT,
  data_criacao TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_org_id UUID;
  v_ano INTEGER;
  v_numero INTEGER;
  v_id UUID;
  v_data_criacao TIMESTAMP WITH TIME ZONE;
BEGIN
  v_uid := auth.uid();

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autorizado';
  END IF;

  v_org_id := public.get_user_current_org_id(v_uid);

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Usuario sem organizacao atual';
  END IF;

  v_ano := EXTRACT(YEAR FROM NOW())::INTEGER;
  v_numero := public.get_next_oficio_number(v_org_id, v_ano);

  INSERT INTO public.oficios (
    numero,
    ano,
    tema,
    assunto,
    destinatario,
    remetente,
    meio_envio,
    texto_final,
    documento_url,
    created_by,
    organization_id
  )
  VALUES (
    v_numero,
    v_ano,
    p_tema,
    p_assunto,
    p_destinatario,
    p_remetente,
    p_meio_envio,
    p_texto_final,
    p_documento_url,
    v_uid,
    v_org_id
  )
  RETURNING
    oficios.id,
    oficios.numero,
    oficios.ano,
    oficios.numero_formatado,
    oficios.data_criacao
  INTO
    v_id,
    numero,
    ano,
    numero_formatado,
    v_data_criacao;

  id := v_id;
  data_criacao := v_data_criacao;

  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancelar_oficio(p_id UUID)
RETURNS TABLE (
  id UUID,
  status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_current_status TEXT;
  v_created_by UUID;
  v_oficio_org_id UUID;
  v_current_org_id UUID;
  v_is_org_admin BOOLEAN;
BEGIN
  v_uid := auth.uid();

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autorizado';
  END IF;

  v_current_org_id := public.get_user_current_org_id(v_uid);

  IF v_current_org_id IS NULL THEN
    RAISE EXCEPTION 'Usuario sem organizacao atual';
  END IF;

  SELECT o.status, o.created_by, o.organization_id
  INTO v_current_status, v_created_by, v_oficio_org_id
  FROM public.oficios o
  WHERE o.id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oficio nao encontrado';
  END IF;

  IF v_oficio_org_id <> v_current_org_id THEN
    RAISE EXCEPTION 'Oficio nao pertence a organizacao atual';
  END IF;

  IF v_current_status = 'cancelado' THEN
    RAISE EXCEPTION 'Oficio ja foi cancelado anteriormente';
  END IF;

  IF v_current_status <> 'ativo' THEN
    RAISE EXCEPTION 'Apenas oficios com status ativo podem ser cancelados';
  END IF;

  SELECT public.has_org_role(v_uid, v_current_org_id, 'admin') INTO v_is_org_admin;

  IF NOT COALESCE(v_is_org_admin, false) THEN
    IF v_created_by IS NULL OR v_created_by <> v_uid THEN
      RAISE EXCEPTION 'Sem permissao para cancelar este oficio';
    END IF;
  END IF;

  UPDATE public.oficios
  SET status = 'cancelado'
  WHERE oficios.id = p_id
  RETURNING oficios.id, oficios.status INTO id, status;

  RETURN NEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_next_oficio_number(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_oficio(UUID) TO authenticated;