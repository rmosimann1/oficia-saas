import { useState } from "react";
import { FileText, Download, User, Calendar, Send, Copy, Loader2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { duplicarOficio } from "@/lib/oficio-duplication";

// Componente de card para listagem de oficios

type MeioEnvio = "manual" | "email" | "correios" | "protocolo" | "whatsapp";

interface OficioCardProps {
  id: string;
  numeroFormatado: string;
  tema: string;
  assunto: string;
  textoFinal: string;
  assinatura: string;
  destinatario: string;
  remetente: string;
  meioEnvio: MeioEnvio;
  dataCriacao: string;
  documentoUrl?: string | null;
  status: "em_elaboracao" | "aprovado" | "cancelado";
}

const meioEnvioLabels: Record<string, string> = {
  manual: "Manual",
  email: "E-mail",
  correios: "Correios",
  protocolo: "Portal",
  whatsapp: "WhatsApp",
};

export function OficioCard({
  id,
  numeroFormatado,
  tema,
  assunto,
  textoFinal,
  assinatura,
  destinatario,
  remetente,
  meioEnvio,
  dataCriacao,
  documentoUrl,
  status,
}: OficioCardProps) {
  const [duplicando, setDuplicando] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();

  const statusInfo =
    status === "cancelado"
      ? { label: "Cancelado", badgeClass: "border-red-200 text-red-600 bg-red-50" }
      : status === "em_elaboracao"
        ? { label: "Em elaboracao", badgeClass: "border-amber-300 text-amber-700 bg-amber-100" }
        : { label: "Aprovado", badgeClass: "border-green-200 text-green-700 bg-green-50" };

  const handleDuplicar = async () => {
    setDuplicando(true);
    try {
      const novoOficio = await duplicarOficio({
        oficio: {
          tema,
          assunto,
          assinatura,
          destinatario,
          remetente,
          meio_envio: meioEnvio,
          texto_final: textoFinal,
        },
        emailUsuarioAtual: user?.email ?? null,
      });

      toast({
        title: "Oficio duplicado",
        description: `Novo registro criado: ${novoOficio.numero_formatado}.`,
      });

      navigate(`/oficio/${novoOficio.id}`);
    } catch (error) {
      console.error("Erro ao duplicar oficio:", error);
      toast({
        variant: "destructive",
        title: "Erro ao duplicar",
        description: "Nao foi possivel duplicar o oficio. Tente novamente.",
      });
    } finally {
      setDuplicando(false);
    }
  };

  const date = new Date(dataCriacao);

  const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);

  return (
    <div
      className={`card-formal hover:shadow-md transition-shadow animate-fade-in relative ${
        status === "cancelado" ? "opacity-75 border-red-100 bg-red-50/10" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div
            className={`p-2 rounded-lg ${status === "cancelado" ? "bg-red-100" : "bg-institucional-light"}`}
          >
            <FileText className={`w-5 h-5 ${status === "cancelado" ? "text-red-500" : "text-primary"}`} />
          </div>
          <div>
            <span className="numero-oficio">{numeroFormatado}</span>
          </div>
          <Badge variant="outline" className={`text-[10px] px-2 py-0 h-5 ml-1 font-normal ${statusInfo.badgeClass}`}>
            {statusInfo.label}
          </Badge>
        </div>

        <div className="flex items-center gap-1">
          {documentoUrl && (
            <a href={documentoUrl} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="gap-2">
                <Download className="w-4 h-4" />
                PDF
              </Button>
            </a>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleDuplicar}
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
        </div>
      </div>

      <h3 className="font-medium text-foreground mb-3 line-clamp-2">{assunto}</h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 flex-shrink-0" />
          <span className="truncate">Para: {destinatario}</span>
        </div>
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 flex-shrink-0" />
          <span className="truncate">De: {remetente}</span>
        </div>
        <div className="flex items-center gap-2">
          <Send className="w-4 h-4 flex-shrink-0" />
          <span>{meioEnvioLabels[meioEnvio] || meioEnvio}</span>
        </div>
        <div className="flex items-center gap-2 sm:col-span-2">
          <Calendar className="w-4 h-4 flex-shrink-0" />
          <span>{dataFormatada}</span>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-border">
        <Link to={`/oficio/${id}`}>
          <Button variant="ghost" size="sm" className="w-full">
            Ver detalhes completos
          </Button>
        </Link>
      </div>
    </div>
  );
}
