-- Criar função para atualizar updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Criar tabela para armazenar configurações de IA
CREATE TABLE public.configuracoes_ia (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  chave TEXT NOT NULL UNIQUE,
  valor TEXT NOT NULL,
  descricao TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.configuracoes_ia ENABLE ROW LEVEL SECURITY;

-- Permitir leitura para usuários autenticados
CREATE POLICY "Usuários autenticados podem ler configurações"
ON public.configuracoes_ia
FOR SELECT
USING (auth.role() = 'authenticated');

-- Permitir atualização para usuários autenticados (administradores no MVP)
CREATE POLICY "Usuários autenticados podem atualizar configurações"
ON public.configuracoes_ia
FOR UPDATE
USING (auth.role() = 'authenticated');

-- Permitir inserção para usuários autenticados
CREATE POLICY "Usuários autenticados podem inserir configurações"
ON public.configuracoes_ia
FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- Trigger para atualizar updated_at
CREATE TRIGGER update_configuracoes_ia_updated_at
BEFORE UPDATE ON public.configuracoes_ia
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Inserir configuração padrão do prompt institucional
INSERT INTO public.configuracoes_ia (chave, valor, descricao) VALUES (
  'prompt_institucional',
  'Você é um redator institucional brasileiro especializado em redigir ofícios formais.

Regras:
- Use linguagem formal e objetiva
- Siga o padrão de redação oficial brasileira
- Inclua saudação inicial apropriada
- Desenvolva o corpo do texto de forma clara e concisa
- Inclua fecho formal (Atenciosamente, Respeitosamente, etc.)
- NÃO inclua número do ofício, data, endereço ou assinatura - apenas o corpo do texto
- O texto deve ter entre 3 e 6 parágrafos
- Seja direto e evite redundâncias',
  'Prompt institucional usado pela IA para gerar sugestões de texto de ofícios'
);