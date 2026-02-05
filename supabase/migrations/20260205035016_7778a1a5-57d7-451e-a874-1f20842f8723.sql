-- Create enum for delivery method
CREATE TYPE public.meio_envio AS ENUM ('manual', 'email', 'correios', 'protocolo');

-- Create oficios table with atomic numbering
CREATE TABLE public.oficios (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    numero INTEGER NOT NULL,
    ano INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM NOW()),
    numero_formatado TEXT GENERATED ALWAYS AS (numero::TEXT || '/' || ano::TEXT) STORED,
    data_criacao TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    assunto TEXT NOT NULL,
    destinatario TEXT NOT NULL,
    remetente TEXT NOT NULL,
    meio_envio meio_envio NOT NULL DEFAULT 'manual',
    texto_final TEXT NOT NULL,
    documento_url TEXT,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Constraint for unique numbering per year
    CONSTRAINT unique_numero_ano UNIQUE (numero, ano)
);

-- Enable Row Level Security
ALTER TABLE public.oficios ENABLE ROW LEVEL SECURITY;

-- Create sequence helper function for atomic numbering
CREATE OR REPLACE FUNCTION public.get_next_oficio_number(p_ano INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    next_num INTEGER;
BEGIN
    -- Lock the table to prevent race conditions
    LOCK TABLE public.oficios IN EXCLUSIVE MODE;
    
    -- Get the next number for the year
    SELECT COALESCE(MAX(numero), 0) + 1 INTO next_num
    FROM public.oficios
    WHERE ano = p_ano;
    
    RETURN next_num;
END;
$$;

-- Create function to create oficio atomically
CREATE OR REPLACE FUNCTION public.criar_oficio(
    p_assunto TEXT,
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
    
    INSERT INTO public.oficios (numero, ano, assunto, destinatario, remetente, meio_envio, texto_final, documento_url, created_by)
    VALUES (v_numero, v_ano, p_assunto, p_destinatario, p_remetente, p_meio_envio, p_texto_final, p_documento_url, auth.uid())
    RETURNING oficios.id, oficios.numero, oficios.ano, oficios.numero_formatado, oficios.data_criacao
    INTO v_id, numero, ano, numero_formatado, v_data_criacao;
    
    id := v_id;
    data_criacao := v_data_criacao;
    
    RETURN NEXT;
END;
$$;

-- RLS Policies: Authenticated users can read all oficios
CREATE POLICY "Authenticated users can view oficios"
ON public.oficios
FOR SELECT
TO authenticated
USING (true);

-- Only the atomic function can insert (no direct inserts allowed)
CREATE POLICY "No direct inserts allowed"
ON public.oficios
FOR INSERT
TO authenticated
WITH CHECK (false);

-- No updates allowed (immutability)
CREATE POLICY "No updates allowed"
ON public.oficios
FOR UPDATE
TO authenticated
USING (false);

-- No deletes allowed (immutability)
CREATE POLICY "No deletes allowed"
ON public.oficios
FOR DELETE
TO authenticated
USING (false);

-- Create profiles table for user info
CREATE TABLE public.profiles (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    email TEXT,
    nome TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

-- Trigger to auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (user_id, email)
    VALUES (NEW.id, NEW.email);
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();