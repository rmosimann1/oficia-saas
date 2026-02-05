import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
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
                  Baixar PDF
                </Button>
              </a>
            )}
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
