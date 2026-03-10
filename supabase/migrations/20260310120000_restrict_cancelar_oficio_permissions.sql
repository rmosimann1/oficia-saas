-- Restrict cancelar_oficio permissions:
-- - admin can cancel any oficio
-- - regular user can cancel only oficio created by themselves

CREATE OR REPLACE FUNCTION public.cancelar_oficio(p_id uuid)
RETURNS TABLE (
    id uuid,
    status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_status text;
    v_created_by uuid;
    v_uid uuid;
    v_is_admin boolean;
BEGIN
    v_uid := auth.uid();

    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Nao autorizado';
    END IF;

    -- Lock row for update and load ownership/status
    SELECT o.status, o.created_by
    INTO v_current_status, v_created_by
    FROM public.oficios o
    WHERE o.id = p_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Oficio nao encontrado';
    END IF;

    IF v_current_status = 'cancelado' THEN
        RAISE EXCEPTION 'Oficio ja foi cancelado anteriormente';
    END IF;

    IF v_current_status <> 'ativo' THEN
        RAISE EXCEPTION 'Apenas oficios com status ativo podem ser cancelados';
    END IF;

    SELECT public.has_role(v_uid, 'admin') INTO v_is_admin;

    IF NOT COALESCE(v_is_admin, false) THEN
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
