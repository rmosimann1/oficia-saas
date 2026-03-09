import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const config = { verify_jwt: true };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-4o-mini";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
    const OPENROUTER_MODEL = Deno.env.get("OPENROUTER_MODEL") || DEFAULT_MODEL;
    const OPENROUTER_SITE_URL = Deno.env.get("OPENROUTER_SITE_URL") || "";
    const OPENROUTER_APP_NAME = Deno.env.get("OPENROUTER_APP_NAME") || "Formal Flow Oficios";

    if (!OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY is not configured");
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: { headers: { Authorization: authHeader } },
      },
    );

    const {
      data: { user },
    } = await supabaseClient.auth.getUser();

    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { tema, destinatario, promptInstitucional } = await req.json();

    if (!tema || typeof tema !== "string" || tema.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "Tema é obrigatório." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (tema.length > 600) {
      return new Response(
        JSON.stringify({ error: "Tema muito longo (max 300 caracteres)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!destinatario || typeof destinatario !== "string" || destinatario.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "Destinatário é obrigatório." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (destinatario.length > 200) {
      return new Response(
        JSON.stringify({ error: "Destinatário muito longo (max 200 caracteres)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (
      promptInstitucional &&
      (typeof promptInstitucional !== "string" || promptInstitucional.length > 15000)
    ) {
      return new Response(
        JSON.stringify({ error: "Prompt Institucional inválido ou muito longo (max 2000 caracteres)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const temaSanitized = tema.trim();
    const destinatarioSanitized = destinatario.trim();
    const instrucoesIA = (promptInstitucional && promptInstitucional.trim()) || PROMPT_PADRAO;

    console.log("Generating text for user:", user.id, "tema:", temaSanitized, "model:", OPENROUTER_MODEL);

    const userPrompt = `Você está redigindo um OFÍCIO institucional formal.

Siga rigorosamente as instruções institucionais abaixo:

${instrucoesIA}

Contexto interno do documento (não mencionar explicitamente como "tema"):
${temaSanitized}

Destinatário do ofício:
${destinatarioSanitized}

Gere apenas o corpo do ofício.
Não inclua número, data ou assinatura.
Não explique nada.
Não inclua comentários.
Use linguagem formal.
Use estrutura adequada de ofício administrativo brasileiro.`;

    if (userPrompt.length > 16000) {
      return new Response(
        JSON.stringify({ error: "O prompt gerado é muito longo. Por favor, reduza o tamanho das entradas." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "X-Title": OPENROUTER_APP_NAME,
    };

    if (OPENROUTER_SITE_URL) {
      headers["HTTP-Referer"] = OPENROUTER_SITE_URL;
    }

    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages: [
          {
            role: "user",
            content: userPrompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns segundos." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos de IA esgotados. Entre em contato com o administrador." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const errorText = await response.text();
      console.error("OpenRouter error:", response.status, errorText);
      throw new Error(`OpenRouter error: ${response.status}`);
    }

    const data = await response.json();
    const sugestao = data.choices?.[0]?.message?.content || "";

    if (!sugestao) {
      throw new Error("OpenRouter returned empty suggestion");
    }

    console.log("Suggestion generated successfully");

    return new Response(
      JSON.stringify({ sugestao }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error: unknown) {
    console.error("Error in gerar-sugestao:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
