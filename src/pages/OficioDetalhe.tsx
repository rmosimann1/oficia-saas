import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { jsPDF } from "jspdf";
import { instituicaoConfig } from "@/config/institucional";
import {
  ArrowLeft,
  Download,
  User,
  Building,
  Send,
  Calendar,
  Loader2,
  FileText,
} from "lucide-react";

interface Oficio {
  id: string;
  numero: number;
  ano: number;
  numero_formatado: string;
  tema: string;
  destinatario: string;
  remetente: string;
  meio_envio: string;
  texto_final: string;
  data_criacao: string;
  documento_url: string | null;
}

const meioEnvioLabels: Record<string, string> = {
  manual: "Entrega Manual",
  email: "E-mail",
  correios: "Correios",
  protocolo: "Protocolo",
};

export default function OficioDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [oficio, setOficio] = useState<Oficio | null>(null);
  const [loading, setLoading] = useState(true);
  const [gerandoPDF, setGerandoPDF] = useState(false);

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
      setOficio(data);
    } catch (error) {
      console.error("Erro ao carregar ofício:", error);
    } finally {
      setLoading(false);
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
          <p className="text-muted-foreground mb-4">Ofício não encontrado.</p>
          <Button variant="outline" onClick={() => navigate("/")}>
            Voltar à listagem
          </Button>
        </div>
      </Layout>
    );
  }

  // Garantir que a data seja exibida em UTC-3
  const date = new Date(oficio.data_criacao);

  // Formatar data em UTC-3
  const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);

  const handleGerarPDF = async () => {
    if (!oficio) return;
    setGerandoPDF(true);

    // 🔍 DEBUG – início do fluxo
    console.log("PDF DEBUG: inicio handleGerarPDF");
    console.log("PDF DEBUG: oficio id:", oficio.id);
    console.log(
      "PDF DEBUG: logoBase64 existe?",
      Boolean((instituicaoConfig as any).logoBase64)
    );
    console.log(
      "PDF DEBUG: inicio logoBase64:",
      (instituicaoConfig as any).logoBase64?.slice(0, 30)
    );
    console.log(
      "PDF DEBUG: tamanho logoBase64:",
      (instituicaoConfig as any).logoBase64?.length
    );

    // Função helper para carregar logo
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
      const margin = 25;
      const contentWidth = pageWidth - margin * 2;
      let yPosition = 20;

      // 1. Carregar Logo (Async/Await Explícito)
      let logoBase64: string | null = null;
      if (instituicaoConfig.logoUrl) {
        logoBase64 = await loadLogoAsBase64(instituicaoConfig.logoUrl);
      }

      // Adicionar logo se carregou
      if (logoBase64 && logoBase64.startsWith("data:image")) {
        console.log("Logo carregada com sucesso. Tamanho:", logoBase64.length);

        // Calcular dimensões (assumindo proporção ou fixo)
        const imgWidth = 40;
        // Para calcular aspect ratio real precisaríamos criar um Image, mas para simplicidade e rapidez vamos usar um aspect ratio fixo ou calcular assincronamente se vital.
        // Dado o pedido de "não alterar layout", vamos manter a lógica anterior de renderizar.
        // Mas o render anterior tinha await num Image(). Vamos simplificar para garantir fluxo.
        // Se quisermos altura correta:
        const imgProps = new Image();
        imgProps.src = logoBase64;
        await new Promise((resolve) => { imgProps.onload = resolve; }); // Esperar carregar props da imagem

        const imgHeight = (imgProps.height * imgWidth) / imgProps.width;
        const xLogo = (pageWidth - imgWidth) / 2;

        doc.addImage(logoBase64, "PNG", xLogo, yPosition, imgWidth, imgHeight);
        yPosition += imgHeight + 5;
      } else {
        console.warn("Logo não carregada ou inválida. Gerando PDF sem logo.");
      }

      // 2. Cabeçalho Institucional
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(instituicaoConfig.nome.toUpperCase(), pageWidth / 2, yPosition, {
        align: "center",
      });
      yPosition += 8;

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(instituicaoConfig.endereco, pageWidth / 2, yPosition, {
        align: "center",
      });
      yPosition += 20;

      // Linha separadora
      doc.setLineWidth(0.5);
      doc.line(margin, yPosition - 10, pageWidth - margin, yPosition - 10);

      // 3. Dados do Ofício (Número e Data)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(`OFÍCIO Nº ${oficio.numero_formatado}`, margin, yPosition);

      doc.setFont("helvetica", "normal");
      doc.text(
        `${dataFormatada}`,
        pageWidth - margin,
        yPosition,
        { align: "right" }
      );
      yPosition += 20;

      // 4. Metadados (Para/De)
      doc.setFontSize(11);
      doc.text(`A: ${oficio.destinatario}`, margin, yPosition);
      yPosition += 7;
      doc.text(`De: ${oficio.remetente}`, margin, yPosition);
      yPosition += 7;
      doc.text(`Assunto: ${oficio.tema}`, margin, yPosition);
      yPosition += 20;

      // 5. Corpo do Texto
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);

      const textoDividido = doc.splitTextToSize(oficio.texto_final, contentWidth);
      doc.text(textoDividido, margin, yPosition);

      // Calcular nova posição Y após o texto
      // Aprox 5pts por linha (se fontsize 11)
      // Melhor usar doc.getTextDimensions ou estimativa. splitText retorna array de strings.
      // O leading padrão é 1.15 * fontSize.
      // Maneira mais simples: incrementar por linha
      yPosition = yPosition + (textoDividido.length * 5);

      yPosition += 30; // Espaço para assinatura

      // 6. Assinatura
      // Verificar se cabe na página, senão adicionar nova página
      if (yPosition > 250) {
        doc.addPage();
        yPosition = 40;
      }

      doc.line(pageWidth / 2 - 40, yPosition, pageWidth / 2 + 40, yPosition); // Linha assinatura
      yPosition += 5;
      doc.text(oficio.remetente.toUpperCase(), pageWidth / 2, yPosition, {
        align: "center",
      });
      yPosition += 5;
      doc.setFontSize(10);
      doc.text(instituicaoConfig.nome, pageWidth / 2, yPosition, {
        align: "center",
      });

      // 7. Rodapé (Data de Geração)
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(
          `Gerado em ${new Date().toLocaleString("pt-BR")} - Sistema Formal Flow`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: "center" }
        );
      }

      doc.save(`Oficio_${oficio.numero}_${oficio.ano}.pdf`);

    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
    } finally {
      setGerandoPDF(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-3xl mx-auto animate-fade-in">
        {/* Voltar */}
        <Button
          variant="ghost"
          onClick={() => navigate("/")}
          className="mb-4 gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar à listagem
        </Button>

        {/* Header do ofício */}
        <div className="card-formal mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg bg-institucional-light">
                <FileText className="w-6 h-6 text-primary" />
              </div>
              <div>
                <span className="numero-oficio-lg">{oficio.numero_formatado}</span>
                <div className="mt-1">
                  <span className="badge-imutavel">Registro imutável</span>
                </div>
              </div>
            </div>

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

          <h2 className="text-xl font-semibold text-foreground mb-6">
            {oficio.tema}
          </h2>

          {/* Metadados */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-secondary/50">
            <div className="flex items-start gap-3">
              <User className="w-5 h-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Destinatário</p>
                <p className="text-sm font-medium text-foreground">{oficio.destinatario}</p>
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
                <p className="text-sm font-medium text-foreground">
                  {meioEnvioLabels[oficio.meio_envio] || oficio.meio_envio}
                </p>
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

        {/* Texto do ofício */}
        <div className="card-formal">
          <h3 className="text-sm font-medium text-muted-foreground mb-4">
            Texto do Ofício
          </h3>
          <div className="prose prose-sm max-w-none text-foreground whitespace-pre-wrap">
            {oficio.texto_final}
          </div>
        </div>
      </div>
    </Layout>
  );
}
