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
BEGIN
    -- Selecionar o status atual e bloquear a linha para atualização
    SELECT o.status INTO v_current_status
    FROM public.oficios o
    WHERE o.id = p_id
    FOR UPDATE;

    -- Verificar se o registro existe
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ofício não encontrado';
    END IF;

    -- Verificar se já está cancelado
    IF v_current_status = 'cancelado' THEN
        RAISE EXCEPTION 'Ofício já foi cancelado anteriormente';
    END IF;

    -- Verificar se está ativo (garantia extra)
    IF v_current_status <> 'ativo' THEN
        RAISE EXCEPTION 'Apenas ofícios com status ativo podem ser cancelados';
    END IF;

    -- Executar o cancelamento
    UPDATE public.oficios
    SET status = 'cancelado'
    WHERE oficios.id = p_id
    RETURNING oficios.id, oficios.status INTO id, status;

    RETURN NEXT;
END;
$$;
