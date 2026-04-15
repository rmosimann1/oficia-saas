import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import { supabase } from "@/integrations/supabase/client";
import { instituicaoConfig } from "@/config/institucional";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

const ACAERT_GREEN: [number, number, number] = [4, 94, 44];
const FOOTER_LINES = [
  "Avenida Engenheiro Max de Souza, 906",
  "Max Tower Business Center - 1º andar",
  "Coqueiros - Florianopolis/SC",
  "CEP 88080-000",
];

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
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    numero: string;
    id: string;
  } | null>(null);

  useEffect(() => {
    const email = user?.email ?? "";
    setFormData((prev) => ({ ...prev, remetente: email }));
  }, [user?.email]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleChange = (field: keyof FormData, value: string) => {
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
        description: "Revise o texto antes de gerar o ofício. Este é apenas um rascunho.",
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

  const gerarPreviewPdfUrl = async (): Promise<string> => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginLeft = 20;
    const marginRight = 20;
    const contentWidth = pageWidth - marginLeft - marginRight;

    const fontSize = 12;
    const lineHeight = fontSize * 1.25 * 0.352778;
    const contentBottom = pageHeight - 34;
    const contentTopRegular = 46;
    const contentTopFirstPage = 62;
    let yPosition = contentTopFirstPage;

    const loadLogoAsBase64 = async (url: string): Promise<string | null> => {
      try {
        const response = await fetch(url);
        const blob = await response.blob();
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      } catch {
        return null;
      }
    };

    let logoBase64: string | null = null;
    if (instituicaoConfig.logoUrl) {
      logoBase64 = await loadLogoAsBase64(instituicaoConfig.logoUrl);
    }

    const dataSomenteData = new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date());

    const drawHeader = (isFirstPage: boolean) => {
      if (logoBase64 && logoBase64.startsWith("data:image")) {
        doc.addImage(logoBase64, "PNG", marginLeft, 10, 52, 18);
      }

      doc.setTextColor(...ACAERT_GREEN);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("www.acaert.com.br", pageWidth - marginRight, 18, { align: "right" });

      if (isFirstPage) {
        doc.setTextColor(0, 0, 0);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text("Oficio ACAERT n° PREVIA", pageWidth - marginRight, 38, { align: "right" });
        doc.setFont("helvetica", "normal");
        doc.text(`Florianopolis, ${dataSomenteData}`, pageWidth - marginRight, 45, {
          align: "right",
        });
      }

      doc.setTextColor(0, 0, 0);
    };

    const drawFooter = () => {
      doc.setTextColor(...ACAERT_GREEN);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      let footerY = pageHeight - 23;
      for (const line of FOOTER_LINES) {
        doc.text(line, marginLeft, footerY);
        footerY += 4;
      }
      doc.setTextColor(0, 0, 0);
    };

    const addNewPage = () => {
      doc.addPage();
      drawHeader(false);
      drawFooter();
      yPosition = contentTopRegular;
    };

    const ensureSpace = (lines = 1) => {
      if (yPosition + lineHeight * lines > contentBottom) {
        addNewPage();
      }
    };

    const drawJustifiedLine = (line: string, y: number, isLastLine: boolean) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const words = trimmed.split(/\s+/);
      if (isLastLine || words.length < 2) {
        doc.text(trimmed, marginLeft, y);
        return;
      }
      const simpleLine = words.join(" ");
      const simpleWidth = doc.getTextWidth(simpleLine);
      const availableExtra = contentWidth - simpleWidth;
      if (availableExtra <= 0) {
        doc.text(simpleLine, marginLeft, y);
        return;
      }
      const spaceWidth = doc.getTextWidth(" ");
      const extraPerGap = availableExtra / (words.length - 1);
      let x = marginLeft;
      for (let i = 0; i < words.length; i += 1) {
        const word = words[i];
        doc.text(word, x, y);
        if (i < words.length - 1) {
          x += doc.getTextWidth(word) + spaceWidth + extraPerGap;
        }
      }
    };

    const drawJustifiedParagraphs = (text: string) => {
      const paragraphs = text.split(/\n/);
      for (const paragraph of paragraphs) {
        const cleanParagraph = paragraph.trim();
        if (!cleanParagraph) {
          ensureSpace(1);
          yPosition += lineHeight;
          continue;
        }
        const lines = doc.splitTextToSize(cleanParagraph, contentWidth) as string[];
        for (let i = 0; i < lines.length; i += 1) {
          ensureSpace(1);
          drawJustifiedLine(lines[i], yPosition, i === lines.length - 1);
          yPosition += lineHeight;
        }
      }
    };

    drawHeader(true);
    drawFooter();

    doc.setFont("helvetica", "normal");
    doc.setFontSize(fontSize);
    doc.setFont("helvetica", "bold");
    doc.text(`A: ${formData.destinatario || "________________________________"}`, marginLeft, yPosition);
    yPosition += lineHeight * 2;

    doc.setFont("helvetica", "bold");
    doc.text(`Assunto: ${formData.assunto || "________________________________"}`, marginLeft, yPosition);
    yPosition += lineHeight * 2.4;

    doc.setFont("helvetica", "normal");
    drawJustifiedParagraphs(formData.textoFinal || "");

    if (formData.assinatura.trim()) {
      ensureSpace(2);
      yPosition += lineHeight;
      const assinaturaLines = doc.splitTextToSize(formData.assinatura.trim(), contentWidth) as string[];
      for (const line of assinaturaLines) {
        ensureSpace(1);
        doc.text(line, marginLeft, yPosition);
        yPosition += lineHeight;
      }
    }

    const blob = doc.output("blob");
    return URL.createObjectURL(blob);
  };

  const handleVisualizarPdf = async () => {
    setPreviewLoading(true);
    try {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      const url = await gerarPreviewPdfUrl();
      setPreviewUrl(url);
      setPreviewOpen(true);
    } catch (error) {
      console.error("Erro ao gerar prévia do PDF:", error);
      toast({
        variant: "destructive",
        title: "Erro ao visualizar PDF",
        description: "Não foi possível gerar a prévia do PDF.",
      });
    } finally {
      setPreviewLoading(false);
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
        description: "Preencha todos os campos antes de gerar.",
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

  if (resultado) {
    return (
      <div className="max-w-2xl mx-auto animate-fade-in">
        <div className="card-formal text-center">
          <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-8 h-8 text-success" />
          </div>

          <h2 className="text-2xl font-semibold text-foreground mb-2">Ofício Gerado com Sucesso</h2>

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
            <Button onClick={() => navigate(`/oficio/${resultado.id}`)}>Ver Registro Completo</Button>
            <Button variant="outline" onClick={() => navigate("/")}>Voltar à Listagem</Button>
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

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="textoFinal">Texto do Ofício *</Label>
              <div className="flex items-center gap-2">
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

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleVisualizarPdf}
                  disabled={previewLoading || loadingSubmit}
                  className="gap-2"
                >
                  {previewLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck className="w-4 h-4" />}
                  {previewLoading ? "Gerando..." : "Visualizar PDF"}
                </Button>
              </div>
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

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-6xl">
          <DialogHeader>
            <DialogTitle>Pré-visualização do PDF</DialogTitle>
          </DialogHeader>
          <div className="w-full h-[75vh] rounded-md border border-border overflow-hidden bg-white">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="Pré-visualização do PDF do ofício"
                className="w-full h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">
                Não foi possível carregar a prévia.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
