import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useConfiguracoesIA } from "@/hooks/useConfiguracoesIA";
import { useAuth } from "@/contexts/AuthContext";
import {
  Loader2,
  Sparkles,
  FileCheck,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

type MeioEnvio = "manual" | "email" | "correios" | "protocolo" | "whatsapp";

interface FormData {
  tema: string;
  assunto: string;
  destinatario: string;
  remetente: string;
  assinatura: string;
  meioEnvio: MeioEnvio;
  textoFinal: string;
}

export function OficioForm() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { getPromptInstitucional } = useConfiguracoesIA();
  const { user } = useAuth();

  const [formData, setFormData] = useState<FormData>({
    tema: "",
    assunto: "",
    destinatario: "",
    remetente: "",
    assinatura: "",
    meioEnvio: "manual",
    textoFinal: "",
  });

  const [loadingIA, setLoadingIA] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [resultado, setResultado] = useState<{
    numero: string;
    id: string;
  } | null>(null);

  useEffect(() => {
    const email = user?.email ?? "";
    setFormData((prev) => ({ ...prev, remetente: email }));
  }, [user?.email]);

  const handleChange = (
    field: keyof FormData,
    value: string
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const gerarSugestaoIA = async () => {
    if (!formData.tema.trim()) {
      toast({
        variant: "destructive",
        title: "Campo obrigatório",
        description: "Preencha o campo Tema para gerar a Sugestão IA.",
      });
      return;
    }

    if (!formData.destinatario.trim()) {
      toast({
        variant: "destructive",
        title: "Campo obrigatório",
        description: "Preencha o campo Destinatário para gerar a Sugestão IA.",
      });
      return;
    }

    setLoadingIA(true);
    try {
      const promptInstitucional = await getPromptInstitucional();

      const { data, error } = await supabase.functions.invoke("gerar-sugestao", {
        body: {
          tema: formData.tema.trim(),
          destinatario: formData.destinatario.trim(),
          promptInstitucional,
        },
      });

      if (error) throw error;

      setFormData((prev) => ({ ...prev, textoFinal: data.sugestao }));
      toast({
        title: "Sugestão gerada",
        description: "Revise o texto antes de finalizar o ofício. Este é apenas um rascunho.",
      });
    } catch (error: any) {
      console.error("Erro ao gerar sugestão:", error);
      toast({
        variant: "destructive",
        title: "Erro na geração",
        description: "Não foi possível gerar a sugestão. Tente novamente.",
      });
    } finally {
      setLoadingIA(false);
    }
  };

  const finalizarOficio = async () => {
    if (
      !formData.tema ||
      !formData.assunto ||
      !formData.destinatario ||
      !formData.remetente ||
      !formData.textoFinal
    ) {
      toast({
        variant: "destructive",
        title: "Campos obrigatórios",
        description: "Preencha todos os campos antes de finalizar.",
      });
      return;
    }

    setLoadingSubmit(true);
    try {
      const { data, error } = await supabase.rpc("criar_oficio", {
        p_tema: formData.tema,
        p_destinatario: formData.destinatario,
        p_remetente: user?.email ?? formData.remetente,
        p_assinatura: formData.assinatura,
        p_meio_envio: formData.meioEnvio,
        p_texto_final: formData.textoFinal,
        p_assunto: formData.assunto,
      });

      if (error) throw error;

      const oficio = data[0];
      setResultado({
        numero: oficio.numero_formatado,
        id: oficio.id,
      });

      toast({
        title: "Ofício gerado com sucesso",
        description: `Número atribuído: ${oficio.numero_formatado}. Status inicial: Em elaboração.`,
      });
    } catch (error: any) {
      console.error("Erro ao criar ofício:", error);
      toast({
        variant: "destructive",
        title: "Erro ao registrar",
        description: "Não foi possível registrar o ofício. Nenhum número foi consumido.",
      });
    } finally {
      setLoadingSubmit(false);
    }
  };

  // Estado de sucesso
  if (resultado) {
    return (
      <div className="max-w-2xl mx-auto animate-fade-in">
        <div className="card-formal text-center">
          <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-8 h-8 text-success" />
          </div>

          <h2 className="text-2xl font-semibold text-foreground mb-2">
            Ofício Gerado com Sucesso
          </h2>

          <p className="text-muted-foreground mb-6">
            O ofício foi gerado{" "}
            <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
              em elaboração
            </span>{" "}
            e pode ser editado antes da aprovação.
          </p>

          <div className="inline-flex flex-col items-center gap-2 mb-8">
            <span className="text-sm text-muted-foreground">Número do Ofício</span>
            <span className="numero-oficio-lg">{resultado.numero}</span>
            <span className="badge-imutavel">Número imutável</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button onClick={() => navigate(`/oficio/${resultado.id}`)}>
              Ver Registro Completo
            </Button>
            <Button variant="outline" onClick={() => navigate("/")}>
              Voltar à Listagem
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-foreground">Novo Ofício</h2>
        <p className="text-muted-foreground text-sm mt-1">
          Preencha os dados abaixo. A numeração será atribuída automaticamente ao gerar o ofício.
        </p>
      </div>

      <div className="card-formal">
        <div className="space-y-5">
          {/* Tema (interno IA) */}
          <div className="space-y-2">
            <Label htmlFor="tema">Tema (interno IA) *</Label>
            <Input
              id="tema"
              placeholder="Ex: Solicitação de informações sobre processo"
              value={formData.tema}
              onChange={(e) => handleChange("tema", e.target.value)}
              disabled={loadingSubmit}
            />
            <p className="text-xs text-muted-foreground">
              Usado como contexto para a Sugestão IA. Não aparece no documento final.
            </p>
          </div>

          {/* Assunto (exibido no ofício) */}
          <div className="space-y-2">
            <Label htmlFor="assunto">Assunto *</Label>
            <Input
              id="assunto"
              placeholder="Ex: Solicitação de documentos - Proc. 001/2026"
              value={formData.assunto}
              onChange={(e) => handleChange("assunto", e.target.value)}
              disabled={loadingSubmit}
            />
            <p className="text-xs text-muted-foreground">
              Este texto será exibido como assunto no documento oficial.
            </p>
          </div>

          {/* Destinatário */}
          <div className="space-y-2">
            <Label htmlFor="destinatario">Destinatário *</Label>
            <Input
              id="destinatario"
              placeholder="Ex: Secretaria de Administração"
              value={formData.destinatario}
              onChange={(e) => handleChange("destinatario", e.target.value)}
              disabled={loadingSubmit}
            />
          </div>

          {/* Remetente */}
          <div className="space-y-2">
            <Label htmlFor="remetente">Remetente *</Label>
            <Input
              id="remetente"
              placeholder="E-mail do usuário logado"
              value={formData.remetente}
              readOnly
              disabled
            />
          </div>

          {/* Assinatura */}
          <div className="space-y-2">
            <Label htmlFor="assinatura">Assinatura</Label>
            <Input
              id="assinatura"
              placeholder="Ex: Presidência ACAERT"
              value={formData.assinatura}
              onChange={(e) => handleChange("assinatura", e.target.value)}
              disabled={loadingSubmit}
            />
          </div>

          {/* Meio de Envio */}
          <div className="space-y-2">
            <Label htmlFor="meioEnvio">Meio de Envio</Label>
            <Select
              value={formData.meioEnvio}
              onValueChange={(value) => handleChange("meioEnvio", value as MeioEnvio)}
              disabled={loadingSubmit}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="email">E-mail</SelectItem>
                <SelectItem value="correios">Correios</SelectItem>
                <SelectItem value="protocolo">Portal</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Texto do Ofício */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="textoFinal">Texto do Ofício *</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={gerarSugestaoIA}
                disabled={loadingIA || loadingSubmit}
                className="gap-2"
              >
                {loadingIA ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Gerando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Sugestão IA
                  </>
                )}
              </Button>
            </div>
            <Textarea
              id="textoFinal"
              placeholder="Digite ou gere uma sugestão de texto usando a IA..."
              value={formData.textoFinal}
              onChange={(e) => handleChange("textoFinal", e.target.value)}
              disabled={loadingSubmit}
              rows={8}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              Revise o texto antes de gerar. Em elaboração ainda será possível ajustar antes da aprovação.
            </p>
          </div>

          {/* Aviso de irreversibilidade */}
          <div className="flex items-start gap-3 p-4 rounded-lg bg-accent/50 border border-accent">
            <AlertCircle className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-foreground">Atenção: ação irreversível</p>
              <p className="text-muted-foreground mt-1">
                Ao gerar, o sistema atribui numeração sequencial imutável e cria o ofício em
                elaboração para revisão antes da aprovação final.
              </p>
            </div>
          </div>

          {/* Botão de finalizar */}
          <Button
            onClick={finalizarOficio}
            disabled={loadingSubmit}
            className="w-full btn-institucional gap-2"
            size="lg"
          >
            {loadingSubmit ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Gerando ofício e atribuindo numeração...
              </>
            ) : (
              <>
                <FileCheck className="w-5 h-5" />
                Gerar Ofício
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
