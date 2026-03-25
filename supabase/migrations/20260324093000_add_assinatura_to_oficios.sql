ALTER TABLE public.oficios
ADD COLUMN IF NOT EXISTS assinatura TEXT NOT NULL DEFAULT '';

DROP FUNCTION IF EXISTS public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT, TEXT);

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
    organization_id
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

GRANT EXECUTE ON FUNCTION public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT, TEXT, TEXT) TO authenticated;
