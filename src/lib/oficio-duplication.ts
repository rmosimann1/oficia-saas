import { supabase } from "@/integrations/supabase/client";

type MeioEnvio = "manual" | "email" | "correios" | "protocolo" | "whatsapp";

export interface DuplicarOficioInput {
  tema: string;
  assunto: string;
  assinatura: string;
  destinatario: string;
  remetente: string;
  meio_envio: MeioEnvio;
  texto_final: string;
}

interface DuplicarOficioParams {
  oficio: DuplicarOficioInput;
  emailUsuarioAtual?: string | null;
}

interface DuplicarOficioResult {
  id: string;
  numero_formatado: string;
}

export async function duplicarOficio({
  oficio,
  emailUsuarioAtual,
}: DuplicarOficioParams): Promise<DuplicarOficioResult> {
  const emailNormalizado = emailUsuarioAtual?.trim() ?? "";
  const remetenteNormalizado = oficio.remetente.trim();
  const mesmoRemetente =
    emailNormalizado.length > 0 &&
    emailNormalizado.toLowerCase() === remetenteNormalizado.toLowerCase();

  const remetenteDuplicado =
    emailNormalizado.length === 0
      ? remetenteNormalizado
      : mesmoRemetente
        ? oficio.remetente
        : emailNormalizado;

  const { data, error } = await supabase.rpc("criar_oficio", {
    p_tema: oficio.tema,
    p_assunto: oficio.assunto,
    p_destinatario: oficio.destinatario,
    p_remetente: remetenteDuplicado,
    p_assinatura: oficio.assinatura,
    p_meio_envio: oficio.meio_envio,
    p_texto_final: oficio.texto_final,
  });

  if (error) {
    throw error;
  }

  const novoOficio = data?.[0];
  if (!novoOficio?.id || !novoOficio?.numero_formatado) {
    throw new Error("Resposta inválida ao duplicar ofício.");
  }

  return {
    id: novoOficio.id,
    numero_formatado: novoOficio.numero_formatado,
  };
}
