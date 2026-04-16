-- Permite editar assinatura no fluxo de ofício em elaboração
-- Mantém compatibilidade com chamadas sem p_assinatura via valor default.

CREATE OR REPLACE FUNCTION public.atualizar_oficio_em_elaboracao(
  p_id UUID,
  p_tema TEXT,
  p_assunto TEXT,
  p_destinatario TEXT,
  p_meio_envio meio_envio,
  p_texto_final TEXT,
  p_assinatura TEXT DEFAULT ''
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
    assinatura = p_assinatura,
    meio_envio = p_meio_envio,
    texto_final = p_texto_final
  WHERE oficios.id = p_id
  RETURNING oficios.id, oficios.status INTO id, status;

  RETURN NEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.atualizar_oficio_em_elaboracao(
  UUID,
  TEXT,
  TEXT,
  TEXT,
  meio_envio,
  TEXT,
  TEXT
) TO authenticated;
