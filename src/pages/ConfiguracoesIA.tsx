import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Save, Sparkles, Info, RotateCcw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

const PROMPT_PADRAO = `Você é um redator institucional brasileiro especializado em redigir ofícios formais.

Regras:
- Use linguagem formal e objetiva
- Siga o padrão de redação oficial brasileira
- Inclua saudação inicial apropriada
- Desenvolva o corpo do texto de forma clara e concisa
- Inclua fecho formal (Atenciosamente, Respeitosamente, etc.)
- NÃO inclua número do ofício, data, endereço ou assinatura - apenas o corpo do texto
- O texto deve ter entre 3 e 6 parágrafos
- Seja direto e evite redundâncias`;

export default function ConfiguracoesIA() {
  const { toast } = useToast();
  const [promptInstitucional, setPromptInstitucional] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [configId, setConfigId] = useState<string | null>(null);

  useEffect(() => {
    fetchConfiguracao();
  }, []);

  const fetchConfiguracao = async () => {
    try {
      const { data, error } = await supabase
        .from("configuracoes_ia")
        .select("*")
        .eq("chave", "prompt_institucional")
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setPromptInstitucional(data.valor);
        setConfigId(data.id);
      } else {
        setPromptInstitucional(PROMPT_PADRAO);
      }
    } catch (error) {
      console.error("Erro ao carregar configuração:", error);
      toast({
        variant: "destructive",
        title: "Erro ao carregar",
        description: "Não foi possível carregar as configurações.",
      });
    } finally {
      setLoading(false);
    }
  };

  const salvarConfiguracao = async () => {
    if (!promptInstitucional.trim()) {
      toast({
        variant: "destructive",
        title: "Campo obrigatório",
        description: "O prompt institucional não pode estar vazio.",
      });
      return;
    }

    setSaving(true);
    try {
      if (configId) {
        // Atualizar configuração existente
        const { error } = await supabase
          .from("configuracoes_ia")
          .update({ valor: promptInstitucional })
          .eq("id", configId);

        if (error) throw error;
      } else {
        // Inserir nova configuração
        const { data, error } = await supabase
          .from("configuracoes_ia")
          .insert({
            chave: "prompt_institucional",
            valor: promptInstitucional,
            descricao: "Prompt institucional usado pela IA para gerar sugestões de texto de ofícios",
          })
          .select()
          .single();

        if (error) throw error;
        setConfigId(data.id);
      }

      toast({
        title: "Configuração salva",
        description: "O prompt institucional foi atualizado com sucesso.",
      });
    } catch (error) {
      console.error("Erro ao salvar configuração:", error);
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: "Não foi possível salvar as configurações.",
      });
    } finally {
      setSaving(false);
    }
  };

  const restaurarPadrao = () => {
    setPromptInstitucional(PROMPT_PADRAO);
    toast({
      title: "Prompt restaurado",
      description: "O texto padrão foi restaurado. Clique em Salvar para confirmar.",
    });
  };

  if (loading) {
    return (
      <Layout>
        <div className="loading-institucional">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm">Carregando configurações...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto animate-fade-in">
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">
              Configurações de IA
            </h2>
          </div>
          <p className="text-muted-foreground text-sm">
            Configure as instruções que a IA utilizará para gerar sugestões de texto.
          </p>
        </div>

        <div className="card-formal">
          <div className="space-y-5">
            <Alert>
              <Info className="w-4 h-4" />
              <AlertDescription>
                O prompt institucional define estilo e padrões formais que a IA seguirá
                ao gerar sugestões de texto para os seus ofícios. Ele será combinado com o tema e o destinatário
                informados pelo usuário no momento da geração.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="prompt">Prompt Institucional</Label>
              <Textarea
                id="prompt"
                value={promptInstitucional}
                onChange={(e) => setPromptInstitucional(e.target.value)}
                placeholder="Digite as instruções institucionais para a IA..."
                rows={14}
                className="font-mono text-sm resize-none"
              />
              <p className="text-xs text-muted-foreground">
                Este texto será enviado à IA junto com o tema do ofício para gerar sugestões contextualizadas.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-border">
              <Button
                variant="outline"
                onClick={restaurarPadrao}
                className="gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Restaurar Padrão
              </Button>
              <Button
                onClick={salvarConfiguracao}
                disabled={saving}
                className="btn-institucional gap-2 sm:ml-auto"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Salvar Configurações
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
