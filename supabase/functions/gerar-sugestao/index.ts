import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const { tema, promptInstitucional } = await req.json();

    if (!tema) {
      return new Response(
        JSON.stringify({ error: "Campo obrigatório: tema" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Usar o prompt institucional fornecido ou o padrão
    const promptFinal = promptInstitucional || PROMPT_PADRAO;

    console.log("Generating text suggestion for tema:", tema);
    console.log("Using institutional prompt:", promptFinal.substring(0, 100) + "...");

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: promptFinal,
          },
          {
            role: "user",
            content: `Tema do ofício: ${tema}

Gere o texto de um ofício formal seguindo rigorosamente as instruções acima. 
Retorne APENAS o corpo do texto, sem explicações, títulos técnicos ou metacomandos.
O texto deve estar pronto para revisão humana.`,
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
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos de IA esgotados. Entre em contato com o administrador." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI Gateway error:", response.status, errorText);
      throw new Error(`AI Gateway error: ${response.status}`);
    }

    const data = await response.json();
    const sugestao = data.choices?.[0]?.message?.content || "";

    console.log("Suggestion generated successfully");

    return new Response(
      JSON.stringify({ sugestao }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in gerar-sugestao:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
