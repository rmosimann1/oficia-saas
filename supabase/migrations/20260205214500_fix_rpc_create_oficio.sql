-- Migration: Fix create_oficio RPC function signature
-- Date: 2026-02-05

BEGIN;

-- 1. Ensure idempotency by dropping potential existing variants of the function
-- Drop the OLD signature if it exists (using p_assunto)
DROP FUNCTION IF EXISTS public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT);

-- Drop the NEW signature if it exists (using p_tema) to ensure a clean recreate
-- Note: Postgres allows overloading, so explicitly dropping ensures we don't have duplicates causing ambiguity
DROP FUNCTION IF EXISTS public.criar_oficio(TEXT, TEXT, TEXT, meio_envio, TEXT, TEXT);

-- 2. Create the function with the correct signature matching the Frontend
CREATE OR REPLACE FUNCTION public.criar_oficio(
    p_tema TEXT,
    p_destinatario TEXT,
    p_remetente TEXT,
    p_meio_envio meio_envio,
    p_texto_final TEXT,
    p_documento_url TEXT DEFAULT NULL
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
    v_ano INTEGER;
    v_numero INTEGER;
    v_id UUID;
    v_data_criacao TIMESTAMP WITH TIME ZONE;
BEGIN
    v_ano := EXTRACT(YEAR FROM NOW())::INTEGER;
    v_numero := public.get_next_oficio_number(v_ano);
    
    INSERT INTO public.oficios (numero, ano, tema, destinatario, remetente, meio_envio, texto_final, documento_url, created_by)
    VALUES (v_numero, v_ano, p_tema, p_destinatario, p_remetente, p_meio_envio, p_texto_final, p_documento_url, auth.uid())
    RETURNING oficios.id, oficios.numero, oficios.ano, oficios.numero_formatado, oficios.data_criacao
    INTO v_id, numero, ano, numero_formatado, v_data_criacao;
    
    id := v_id;
    data_criacao := v_data_criacao;
    
    RETURN NEXT;
END;
$$;

COMMIT;
