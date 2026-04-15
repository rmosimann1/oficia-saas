-- Etapa 1: novo ciclo de vida do ofício
-- - status: em_elaboracao | aprovado | cancelado
-- - criação gera ofício em elaboração
-- - aprovação trava edição e atualiza data_criacao para data de aprovação
-- - cancelamento permitido para em_elaboracao e aprovado

ALTER TABLE public.oficios
ADD COLUMN IF NOT EXISTS data_geracao TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS data_aprovacao TIMESTAMPTZ;

ALTER TABLE public.oficios
DROP CONSTRAINT IF EXISTS oficios_status_check;

UPDATE public.oficios
SET status = lower(trim(status));

UPDATE public.oficios
SET status = 'aprovado'
WHERE status = 'ativo';

UPDATE public.oficios
SET status = 'aprovado'
WHERE status NOT IN ('em_elaboracao', 'aprovado', 'cancelado');

ALTER TABLE public.oficios
ADD CONSTRAINT oficios_status_check
CHECK (status IN ('em_elaboracao', 'aprovado', 'cancelado'));

ALTER TABLE public.oficios
ALTER COLUMN status SET DEFAULT 'em_elaboracao';

UPDATE public.oficios
SET data_geracao = COALESCE(data_geracao, data_criacao);

UPDATE public.oficios
SET data_aprovacao = COALESCE(data_aprovacao, data_criacao)
WHERE status = 'aprovado';

ALTER TABLE public.oficios
ALTER COLUMN data_geracao SET NOT NULL,
ALTER COLUMN data_geracao SET DEFAULT NOW();

DROP FUNCTION IF EXISTS public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.criar_oficio(
  p_tema TEXT,
  p_destinatario TEXT,
  p_remetente TEXT,
  p_meio_envio meio_envio,
  p_texto_final TEXT,
  p_documento_url TEXT DEFAULT NULL,
  p_assunto TEXT DEFAULT '',
  p_assinatura TEXT DEFAULT ''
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
    assinatura,
    destinatario,
    remetente,
    meio_envio,
    texto_final,
    documento_url,
    created_by,
    organization_id,
    status,
    data_geracao,
    data_aprovacao
  )
  VALUES (
    v_numero,
    v_ano,
    p_tema,
    p_assunto,
    p_assinatura,
    p_destinatario,
    p_remetente,
    p_meio_envio,
    p_texto_final,
    p_documento_url,
    v_uid,
    v_org_id,
    'em_elaboracao',
    NOW(),
    NULL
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

CREATE OR REPLACE FUNCTION public.aprovar_oficio(p_id UUID)
RETURNS TABLE (
  id UUID,
  status TEXT,
  data_criacao TIMESTAMP WITH TIME ZONE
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
  v_now TIMESTAMP WITH TIME ZONE;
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

  IF v_current_status <> 'em_elaboracao' THEN
    RAISE EXCEPTION 'Apenas oficios em elaboracao podem ser aprovados';
  END IF;

  SELECT public.has_org_role(v_uid, v_current_org_id, 'admin') INTO v_is_org_admin;

  IF NOT COALESCE(v_is_org_admin, false) THEN
    IF v_created_by IS NULL OR v_created_by <> v_uid THEN
      RAISE EXCEPTION 'Sem permissao para aprovar este oficio';
    END IF;
  END IF;

  v_now := NOW();

  UPDATE public.oficios
  SET
    status = 'aprovado',
    data_aprovacao = v_now,
    data_criacao = v_now
  WHERE oficios.id = p_id
  RETURNING oficios.id, oficios.status, oficios.data_criacao
  INTO id, status, data_criacao;

  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.atualizar_oficio_em_elaboracao(
  p_id UUID,
  p_tema TEXT,
  p_assunto TEXT,
  p_destinatario TEXT,
  p_meio_envio meio_envio,
  p_texto_final TEXT
)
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

  IF v_current_status <> 'em_elaboracao' THEN
    RAISE EXCEPTION 'Somente oficios em elaboracao podem ser editados';
  END IF;

  SELECT public.has_org_role(v_uid, v_current_org_id, 'admin') INTO v_is_org_admin;

  IF NOT COALESCE(v_is_org_admin, false) THEN
    IF v_created_by IS NULL OR v_created_by <> v_uid THEN
      RAISE EXCEPTION 'Sem permissao para editar este oficio';
    END IF;
  END IF;

  UPDATE public.oficios
  SET
    tema = p_tema,
    assunto = p_assunto,
    destinatario = p_destinatario,
    meio_envio = p_meio_envio,
    texto_final = p_texto_final
  WHERE oficios.id = p_id
  RETURNING oficios.id, oficios.status INTO id, status;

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

  IF v_current_status NOT IN ('em_elaboracao', 'aprovado') THEN
    RAISE EXCEPTION 'Somente oficios em elaboracao ou aprovados podem ser cancelados';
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

GRANT EXECUTE ON FUNCTION public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aprovar_oficio(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_oficio_em_elaboracao(UUID, TEXT, TEXT, TEXT, meio_envio, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_oficio(UUID) TO authenticated;
