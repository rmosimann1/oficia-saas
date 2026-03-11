import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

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
      return jsonResponse({ error: "Nao autorizado" }, 401);
    }

    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: callerUser },
      error: callerError,
    } = await anonClient.auth.getUser();

    if (callerError || !callerUser) {
      return jsonResponse({ error: "Nao autorizado" }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: currentOrgId, error: orgError } = await adminClient.rpc(
      "get_user_current_org_id",
      { _user_id: callerUser.id },
    );

    if (orgError || !currentOrgId) {
      return jsonResponse({ error: "Admin sem organizacao atual" }, 400);
    }

    const { data: isOrgAdmin, error: orgAdminError } = await adminClient.rpc(
      "has_org_role",
      {
        _user_id: callerUser.id,
        _organization_id: currentOrgId,
        _role: "admin",
      },
    );

    if (orgAdminError || !isOrgAdmin) {
      return jsonResponse(
        { error: "Apenas admins da organizacao podem convidar usuarios" },
        403,
      );
    }

    const { email } = await req.json();
    if (!email || typeof email !== "string") {
      return jsonResponse({ error: "E-mail e obrigatorio" }, 400);
    }

    const normalizedEmail = email.trim().toLowerCase();

    const inviteRedirectUrl =
      Deno.env.get("INVITE_REDIRECT_URL") ||
      Deno.env.get("SITE_URL") ||
      Deno.env.get("FRONTEND_URL") ||
      undefined;

    let invitedUserId: string | null = null;
    let usedFallback = false;
    let linkedExistingUser = false;

    const linkUserToCurrentOrg = async (targetUserId: string) => {
      const { error: memberError } = await adminClient
        .from("organization_members")
        .upsert(
          {
            organization_id: currentOrgId,
            user_id: targetUserId,
            role: "member",
          },
          { onConflict: "organization_id,user_id" },
        );

      if (memberError) throw memberError;

      const { error: profileUpsertError } = await adminClient
        .from("profiles")
        .upsert(
          {
            user_id: targetUserId,
            email: normalizedEmail,
          },
          { onConflict: "user_id" },
        );

      if (profileUpsertError) throw profileUpsertError;

      const { error: profileUpdateError } = await adminClient
        .from("profiles")
        .update({ current_organization_id: currentOrgId })
        .eq("user_id", targetUserId)
        .is("current_organization_id", null);

      if (profileUpdateError) throw profileUpdateError;
    };

    const inviteWithFallback = async () => {
      if (inviteRedirectUrl) {
        const firstAttempt = await adminClient.auth.admin.inviteUserByEmail(
          normalizedEmail,
          { redirectTo: inviteRedirectUrl },
        );

        if (!firstAttempt.error) {
          return firstAttempt;
        }

        const shouldFallback =
          typeof firstAttempt.error.message === "string" &&
          /redirect|url|uri|allow/i.test(firstAttempt.error.message);

        if (!shouldFallback) {
          return firstAttempt;
        }

        const secondAttempt = await adminClient.auth.admin.inviteUserByEmail(
          normalizedEmail,
        );

        usedFallback = !secondAttempt.error;
        return secondAttempt;
      }

      return await adminClient.auth.admin.inviteUserByEmail(normalizedEmail);
    };

    const inviteResult = await inviteWithFallback();

    if (!inviteResult.error) {
      invitedUserId = inviteResult.data.user?.id ?? null;
      if (invitedUserId) {
        await linkUserToCurrentOrg(invitedUserId);
      }
    } else {
      const alreadyRegistered =
        typeof inviteResult.error.message === "string" &&
        /already\s+been\s+registered|already\s+registered/i.test(
          inviteResult.error.message,
        );

      if (!alreadyRegistered) {
        return jsonResponse({ error: inviteResult.error.message }, 400);
      }

      const { data: existingProfile, error: profileLookupError } = await adminClient
        .from("profiles")
        .select("user_id")
        .ilike("email", normalizedEmail)
        .maybeSingle();

      if (profileLookupError || !existingProfile?.user_id) {
        return jsonResponse(
          { error: "Usuario ja existe, mas nao foi possivel vincular a organizacao" },
          400,
        );
      }

      invitedUserId = existingProfile.user_id;
      linkedExistingUser = true;
      await linkUserToCurrentOrg(invitedUserId);
    }

    return jsonResponse({
      success: true,
      userId: invitedUserId,
      organizationId: currentOrgId,
      redirectTo: inviteRedirectUrl ?? null,
      usedFallback,
      linkedExistingUser,
    });
  } catch (error: unknown) {
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Erro ao convidar usuario" },
      500,
    );
  }
});