ALTER TABLE public.oficios ADD COLUMN assunto text NOT NULL DEFAULT '';

-- Update criar_oficio function to accept assunto
CREATE OR REPLACE FUNCTION public.criar_oficio(p_tema text, p_destinatario text, p_remetente text, p_meio_envio meio_envio, p_texto_final text, p_documento_url text DEFAULT NULL::text, p_assunto text DEFAULT ''::text)
 RETURNS TABLE(id uuid, numero integer, ano integer, numero_formatado text, data_criacao timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_ano INTEGER;
    v_numero INTEGER;
    v_id UUID;
    v_data_criacao TIMESTAMP WITH TIME ZONE;
BEGIN
    v_ano := EXTRACT(YEAR FROM NOW())::INTEGER;
    v_numero := public.get_next_oficio_number(v_ano);
    
    INSERT INTO public.oficios (numero, ano, tema, destinatario, remetente, meio_envio, texto_final, documento_url, created_by, assunto)
    VALUES (v_numero, v_ano, p_tema, p_destinatario, p_remetente, p_meio_envio, p_texto_final, p_documento_url, auth.uid(), p_assunto)
    RETURNING oficios.id, oficios.numero, oficios.ano, oficios.numero_formatado, oficios.data_criacao
    INTO v_id, numero, ano, numero_formatado, v_data_criacao;
    
    id := v_id;
    data_criacao := v_data_criacao;
    
    RETURN NEXT;
END;
$function$;