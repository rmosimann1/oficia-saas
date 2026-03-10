import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Não autorizado" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await anonClient.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Não autorizado" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: isAdmin } = await adminClient.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });

    if (!isAdmin) {
      return new Response(
        JSON.stringify({ error: "Apenas administradores podem convidar usuários" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { email } = await req.json();
    if (!email) {
      return new Response(
        JSON.stringify({ error: "E-mail é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const inviteRedirectUrl =
      Deno.env.get("INVITE_REDIRECT_URL") ||
      Deno.env.get("SITE_URL") ||
      Deno.env.get("FRONTEND_URL") ||
      undefined;

    let data: any = null;
    let error: any = null;
    let usedFallback = false;

    if (inviteRedirectUrl) {
      const firstAttempt = await adminClient.auth.admin.inviteUserByEmail(email, {
        redirectTo: inviteRedirectUrl,
      });
      data = firstAttempt.data;
      error = firstAttempt.error;

      const shouldFallback =
        !!error &&
        typeof error.message === "string" &&
        /redirect|url|uri|allow/i.test(error.message);

      if (shouldFallback) {
        console.warn("Invite with redirect failed, retrying without redirectTo:", error.message);
        const secondAttempt = await adminClient.auth.admin.inviteUserByEmail(email);
        data = secondAttempt.data;
        error = secondAttempt.error;
        usedFallback = !secondAttempt.error;
      }
    } else {
      const directAttempt = await adminClient.auth.admin.inviteUserByEmail(email);
      data = directAttempt.data;
      error = directAttempt.error;
    }

    if (error) {
      return new Response(
        JSON.stringify({ error: error.message }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: data.user,
        redirectTo: inviteRedirectUrl ?? null,
        usedFallback,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
