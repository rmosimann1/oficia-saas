import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { jsPDF } from "jspdf";
import { instituicaoConfig } from "@/config/institucional";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  ArrowLeft,
  Download,
  User,
  Building,
  Send,
  Calendar,
  Loader2,
  FileText,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Save,
  Copy,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { duplicarOficio } from "@/lib/oficio-duplication";

interface Oficio {
  id: string;
  numero: number;
  ano: number;
  numero_formatado: string;
  created_by: string | null;
  tema: string;
  assunto: string;
  assinatura: string;
  destinatario: string;
  remetente: string;
  meio_envio: string;
  texto_final: string;
  data_criacao: string;
  documento_url: string | null;
  status: "em_elaboracao" | "aprovado" | "cancelado";
}

type MeioEnvio = "manual" | "email" | "correios" | "protocolo" | "whatsapp";

const meioEnvioLabels: Record<string, string> = {
  manual: "Entrega Manual",
  email: "E-mail",
  correios: "Correios",
  protocolo: "Portal",
  whatsapp: "WhatsApp",
};

const ACAERT_GREEN: [number, number, number] = [4, 94, 44];
const FOOTER_LINES = [
  "Avenida Engenheiro Max de Souza, 906",
  "Max Tower Business Center - 1º andar",
  "Coqueiros - Florianopolis/SC",
  "CEP 88080-000",
];

export default function OficioDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isAdmin } = useAuth();
  const [oficio, setOficio] = useState<Oficio | null>(null);
  const [loading, setLoading] = useState(true);
  const [gerandoPDF, setGerandoPDF] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [aprovando, setAprovando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [editData, setEditData] = useState({
    tema: "",
    assunto: "",
    destinatario: "",
    assinatura: "",
    meio_envio: "manual" as MeioEnvio,
    texto_final: "",
  });

  useEffect(() => {
    if (id) {
      fetchOficio();
    }
  }, [id]);

  const fetchOficio = async () => {
    try {
      const { data, error } = await supabase
        .from("oficios")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      const oficioData = data as Oficio;
      setOficio(oficioData);
      setEditData({
        tema: oficioData.tema,
        assunto: oficioData.assunto,
        destinatario: oficioData.destinatario,
        assinatura: oficioData.assinatura,
        meio_envio: oficioData.meio_envio as MeioEnvio,
        texto_final: oficioData.texto_final,
      });
    } catch (error) {
      console.error("Erro ao carregar oficio:", error);
      toast({
        variant: "destructive",
        title: "Erro ao carregar",
        description: "Nao foi possivel carregar os dados do oficio.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCancelarOficio = async () => {
    if (!oficio) return;

    setCancelando(true);
    try {
      const { error } = await supabase.rpc("cancelar_oficio", {
        p_id: oficio.id,
      });

      if (error) throw error;

      setOficio({ ...oficio, status: "cancelado" });
      toast({
        title: "Oficio cancelado",
        description: "O oficio foi cancelado com sucesso.",
      });
    } catch (error: any) {
      console.error("Erro ao cancelar oficio:", error);

      const message = String(error?.message || "").toLowerCase();
      let description = "Nao foi possivel cancelar o oficio. Tente novamente.";

      if (message.includes("sem permissao") || message.includes("sem permissão")) {
        description = "Voce nao tem permissao para cancelar oficio criado por outro usuario.";
      } else if (message.includes("nao autorizado") || message.includes("não autorizado")) {
        description = "Voce precisa estar autenticado para cancelar um oficio.";
      }

      toast({
        variant: "destructive",
        title: "Erro ao cancelar",
        description,
      });
    } finally {
      setCancelando(false);
    }
  };

  const handleSalvarEdicao = async () => {
    if (!oficio) return;

    setSalvandoEdicao(true);
    try {
      const { error } = await supabase.rpc("atualizar_oficio_em_elaboracao", {
        p_id: oficio.id,
        p_tema: editData.tema,
        p_assunto: editData.assunto,
        p_destinatario: editData.destinatario,
        p_assinatura: editData.assinatura,
        p_meio_envio: editData.meio_envio,
        p_texto_final: editData.texto_final,
      });

      if (error) throw error;

      setOficio({
        ...oficio,
        tema: editData.tema,
        assunto: editData.assunto,
        destinatario: editData.destinatario,
        assinatura: editData.assinatura,
        meio_envio: editData.meio_envio,
        texto_final: editData.texto_final,
      });

      toast({
        title: "Ofício atualizado",
        description: "As alterações foram salvas com sucesso.",
      });
    } catch (error) {
      console.error("Erro ao atualizar oficio:", error);
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: "Não foi possível salvar as alterações.",
      });
    } finally {
      setSalvandoEdicao(false);
    }
  };

  const handleAprovarOficio = async () => {
    if (!oficio) return;

    setAprovando(true);
    try {
      const { data, error } = await supabase.rpc("aprovar_oficio", { p_id: oficio.id });
      if (error) throw error;

      const updated = data?.[0];
      setOficio({
        ...oficio,
        status: "aprovado",
        data_criacao: updated?.data_criacao ?? oficio.data_criacao,
      });

      toast({
        title: "Ofício aprovado",
        description: "O ofício foi aprovado e não pode mais ser editado.",
      });
    } catch (error) {
      console.error("Erro ao aprovar oficio:", error);
      toast({
        variant: "destructive",
        title: "Erro ao aprovar",
        description: "Não foi possível aprovar o ofício.",
      });
    } finally {
      setAprovando(false);
    }
  };

  const handleDuplicarOficio = async () => {
    if (!oficio) return;

    setDuplicando(true);
    try {
      const novoOficio = await duplicarOficio({
        oficio: {
          tema: oficio.tema,
          assunto: oficio.assunto,
          assinatura: oficio.assinatura,
          destinatario: oficio.destinatario,
          remetente: oficio.remetente,
          meio_envio: oficio.meio_envio as MeioEnvio,
          texto_final: oficio.texto_final,
        },
        emailUsuarioAtual: user?.email ?? null,
      });

      toast({
        title: "Ofício duplicado",
        description: `Novo registro criado: ${novoOficio.numero_formatado}.`,
      });

      navigate(`/oficio/${novoOficio.id}`);
    } catch (error) {
      console.error("Erro ao duplicar ofício:", error);
      toast({
        variant: "destructive",
        title: "Erro ao duplicar",
        description: "Não foi possível duplicar o ofício. Tente novamente.",
      });
    } finally {
      setDuplicando(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="loading-institucional">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm">Carregando registro...</p>
        </div>
      </Layout>
    );
  }

  if (!oficio) {
    return (
      <Layout>
        <div className="card-formal text-center py-12">
          <p className="text-muted-foreground mb-4">Oficio nao encontrado.</p>
          <Button variant="outline" onClick={() => navigate("/")}>
            Voltar a listagem
          </Button>
        </div>
      </Layout>
    );
  }

  const date = new Date(oficio.data_criacao);

  const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);

  const dataSomenteData = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(date);

  const podeEditarEmElaboracao =
    oficio.status === "em_elaboracao" && (isAdmin || oficio.created_by === user?.id);

  const statusBadgeProps =
    oficio.status === "cancelado"
      ? {
          variant: "destructive" as const,
          className: "",
          icon: <XCircle className="w-3 h-3" />,
          label: "CANCELADO",
        }
      : oficio.status === "em_elaboracao"
        ? {
            variant: "outline" as const,
            className: "border-amber-300 text-amber-700 bg-amber-100",
            icon: <AlertTriangle className="w-3 h-3" />,
            label: "EM ELABORAÇÃO",
          }
        : {
            variant: "default" as const,
            className: "bg-green-600 hover:bg-green-700",
            icon: <CheckCircle2 className="w-3 h-3" />,
            label: "APROVADO",
          };

  const handleGerarPDF = async () => {
    if (!oficio) return;

    setGerandoPDF(true);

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
      } catch (error) {
        console.error("Erro ao carregar logo:", error);
        return null;
      }
    };

    try {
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
      let currentPage = 1;

      let logoBase64: string | null = null;
      if (instituicaoConfig.logoUrl) {
        logoBase64 = await loadLogoAsBase64(instituicaoConfig.logoUrl);
      }

      const drawCancelWatermark = () => {
        if (oficio.status !== "cancelado") return;
        doc.setTextColor(220, 0, 0);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(48);
        doc.text("CANCELADO", pageWidth / 2, pageHeight / 2, {
          align: "center",
          angle: 45,
        });
        doc.setTextColor(0, 0, 0);
      };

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
          doc.text(`Oficio ACAERT n° ${oficio.numero_formatado}`, pageWidth - marginRight, 38, {
            align: "right",
          });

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
        currentPage += 1;
        drawHeader(false);
        drawFooter();
        drawCancelWatermark();
        yPosition = contentTopRegular;
      };

      const ensureSpace = (lines = 1) => {
        if (yPosition + lineHeight * lines > contentBottom) {
          addNewPage();
        }
      };

      const drawJustifiedLine = (line: string, y: number, isLastLine: boolean) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return;
        }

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
      drawCancelWatermark();

      doc.setFont("helvetica", "normal");
      doc.setFontSize(fontSize);

      doc.setFont("helvetica", "bold");
      doc.text(`A: ${oficio.destinatario}`, marginLeft, yPosition);
      yPosition += lineHeight * 2;

      doc.setFont("helvetica", "bold");
      doc.text(`Assunto: ${oficio.assunto}`, marginLeft, yPosition);
      yPosition += lineHeight * 2.4;

      doc.setFont("helvetica", "normal");
      drawJustifiedParagraphs(oficio.texto_final);

      if (oficio.assinatura?.trim()) {
        ensureSpace(2);
        yPosition += lineHeight;
        doc.setFont("helvetica", "normal");
        const assinaturaLines = doc.splitTextToSize(oficio.assinatura.trim(), contentWidth) as string[];
        for (const line of assinaturaLines) {
          ensureSpace(1);
          doc.text(line, marginLeft, yPosition);
          yPosition += lineHeight;
        }
      }

      doc.save(`Oficio_${oficio.numero}_${oficio.ano}.pdf`);
    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
      toast({
        variant: "destructive",
        title: "Erro ao gerar PDF",
        description: "Ocorreu um erro ao gerar o documento.",
      });
    } finally {
      setGerandoPDF(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-3xl mx-auto animate-fade-in relative">
        <Button variant="ghost" onClick={() => navigate("/")} className="mb-4 gap-2">
          <ArrowLeft className="w-4 h-4" />
          Voltar a listagem
        </Button>

        {oficio.status === "cancelado" && (
          <Alert variant="destructive" className="mb-6 border-red-200 bg-red-50 text-red-900">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Oficio Cancelado</AlertTitle>
            <AlertDescription>
              Este oficio foi cancelado e nao tem mais validade.
            </AlertDescription>
          </Alert>
        )}

        <div
          className={`card-formal mb-6 ${
            oficio.status === "cancelado" ? "border-red-200 opacity-90" : ""
          }`}
        >
          <div className="flex flex-col gap-4 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`p-3 rounded-lg ${
                    oficio.status === "cancelado" ? "bg-red-100" : "bg-institucional-light"
                  }`}
                >
                  <FileText
                    className={`w-6 h-6 ${
                      oficio.status === "cancelado" ? "text-red-600" : "text-primary"
                    }`}
                  />
                </div>
                <div>
                  <div className="flex items-center gap-3">
                    <span className="numero-oficio-lg">{oficio.numero_formatado}</span>
                    <Badge
                      variant={statusBadgeProps.variant}
                      className={statusBadgeProps.className}
                    >
                      <span className="flex items-center gap-1">
                        {statusBadgeProps.icon} {statusBadgeProps.label}
                      </span>
                    </Badge>
                  </div>
                  <div className="mt-1">
                    <span className="badge-imutavel">Registro imutavel</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 flex-wrap">
                {oficio.status === "em_elaboracao" && podeEditarEmElaboracao && (
                  <Button
                    className="gap-2 bg-amber-600 hover:bg-amber-700"
                    onClick={handleAprovarOficio}
                    disabled={aprovando}
                  >
                    {aprovando ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {aprovando ? "Aprovando..." : "Aprovar Ofício"}
                  </Button>
                )}

                {oficio.status === "aprovado" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={handleDuplicarOficio}
                        disabled={duplicando}
                        aria-label="Duplicar"
                      >
                        {duplicando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Duplicar</p>
                    </TooltipContent>
                  </Tooltip>
                )}

                {oficio.documento_url && (
                  <a href={oficio.documento_url} target="_blank" rel="noopener noreferrer">
                    <Button className="btn-institucional gap-2">
                      <Download className="w-4 h-4" />
                      Anexo
                    </Button>
                  </a>
                )}

                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={handleGerarPDF}
                  disabled={gerandoPDF}
                >
                  {gerandoPDF ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  {gerandoPDF ? "Gerando..." : "Gerar PDF"}
                </Button>
              </div>
            </div>
          </div>

          <div className="mb-6">
            {podeEditarEmElaboracao ? (
              <div className="space-y-2">
                <Label htmlFor="assunto-edicao">Assunto</Label>
                <Input
                  id="assunto-edicao"
                  value={editData.assunto}
                  onChange={(e) => setEditData((prev) => ({ ...prev, assunto: e.target.value }))}
                />
              </div>
            ) : (
              <h2 className="text-xl font-semibold text-foreground">{oficio.assunto}</h2>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-secondary/50">
            <div className="flex items-start gap-3">
              <User className="w-5 h-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Destinatario</p>
                {podeEditarEmElaboracao ? (
                  <Input
                    value={editData.destinatario}
                    onChange={(e) => setEditData((prev) => ({ ...prev, destinatario: e.target.value }))}
                  />
                ) : (
                  <p className="text-sm font-medium text-foreground">{oficio.destinatario}</p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Building className="w-5 h-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Remetente</p>
                <p className="text-sm font-medium text-foreground">{oficio.remetente}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Send className="w-5 h-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Meio de Envio</p>
                {podeEditarEmElaboracao ? (
                  <Select
                    value={editData.meio_envio}
                    onValueChange={(value) =>
                      setEditData((prev) => ({ ...prev, meio_envio: value as MeioEnvio }))
                    }
                  >
                    <SelectTrigger className="w-[220px]">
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
                ) : (
                  <p className="text-sm font-medium text-foreground">
                    {meioEnvioLabels[oficio.meio_envio] || oficio.meio_envio}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="w-5 h-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Data de Registro</p>
                <p className="text-sm font-medium text-foreground">{dataFormatada}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card-formal mb-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2">
            Tema (utilizado para geração do texto com IA)
          </h3>
          {podeEditarEmElaboracao ? (
            <Input
              value={editData.tema}
              onChange={(e) => setEditData((prev) => ({ ...prev, tema: e.target.value }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{oficio.tema}</p>
          )}
        </div>

        <div className={`card-formal ${oficio.status === "cancelado" ? "opacity-75" : ""}`}>
          <h3 className="text-sm font-medium text-muted-foreground mb-4">Texto do Oficio</h3>
          {podeEditarEmElaboracao ? (
            <Textarea
              rows={10}
              value={editData.texto_final}
              onChange={(e) => setEditData((prev) => ({ ...prev, texto_final: e.target.value }))}
              className="resize-y"
            />
          ) : (
            <div className="prose prose-sm max-w-none text-foreground whitespace-pre-wrap relative">
              {oficio.status === "cancelado" && (
                <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none select-none overflow-hidden">
                  <span className="text-9xl font-bold text-red-500 transform -rotate-12">
                    CANCELADO
                  </span>
                </div>
              )}
              {oficio.texto_final}
            </div>
          )}
        </div>

        {podeEditarEmElaboracao && (
          <div className="mt-4 flex justify-end">
            <Button className="gap-2" onClick={handleSalvarEdicao} disabled={salvandoEdicao}>
              {salvandoEdicao ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {salvandoEdicao ? "Salvando..." : "Salvar alterações"}
            </Button>
          </div>
        )}

        <div className="card-formal mt-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2">Assinatura</h3>
          {podeEditarEmElaboracao ? (
            <Input
              value={editData.assinatura}
              onChange={(e) => setEditData((prev) => ({ ...prev, assinatura: e.target.value }))}
            />
          ) : (
            <p className="text-sm text-foreground whitespace-pre-wrap">
              {oficio.assinatura || "-"}
            </p>
          )}
        </div>

        {oficio.status !== "cancelado" && (
          <div className="flex justify-center mt-8">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="gap-2">
                  <XCircle className="w-4 h-4" />
                  Cancelar Oficio
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancelar Oficio</AlertDialogTitle>
                  <AlertDialogDescription>
                    Tem certeza que deseja cancelar este oficio? Esta acao e irreversivel e tornara
                    o documento invalido.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Voltar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleCancelarOficio}
                    className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
                    disabled={cancelando}
                  >
                    {cancelando ? "Cancelando..." : "Sim, cancelar oficio"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
    </Layout>
  );
}
