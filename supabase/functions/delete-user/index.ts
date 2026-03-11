import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Nao autorizado" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: callerUser },
      error: callerError,
    } = await callerClient.auth.getUser();

    if (callerError || !callerUser) {
      return jsonResponse({ error: "Nao autorizado" }, 401);
    }

    const callerId = callerUser.id;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: currentOrgId, error: orgError } = await adminClient.rpc(
      "get_user_current_org_id",
      { _user_id: callerId },
    );

    if (orgError || !currentOrgId) {
      return jsonResponse({ error: "Admin sem organizacao atual" }, 400);
    }

    const { data: isOrgAdmin, error: orgAdminError } = await adminClient.rpc(
      "has_org_role",
      {
        _user_id: callerId,
        _organization_id: currentOrgId,
        _role: "admin",
      },
    );

    if (orgAdminError || !isOrgAdmin) {
      return jsonResponse(
        { error: "Apenas admins da organizacao podem remover usuarios" },
        403,
      );
    }

    const { targetUserId } = await req.json();
    if (!targetUserId || typeof targetUserId !== "string") {
      return jsonResponse({ error: "ID do usuario e obrigatorio" }, 400);
    }

    if (targetUserId === callerId) {
      return jsonResponse({ error: "Voce nao pode remover sua propria conta" }, 400);
    }

    const { data: targetMembership, error: membershipError } = await adminClient
      .from("organization_members")
      .select("id, role")
      .eq("organization_id", currentOrgId)
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (membershipError) {
      return jsonResponse({ error: membershipError.message }, 400);
    }

    if (!targetMembership) {
      return jsonResponse(
        { error: "Usuario nao pertence a organizacao atual" },
        404,
      );
    }

    if (targetMembership.role === "admin") {
      const { count: adminCount, error: adminCountError } = await adminClient
        .from("organization_members")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", currentOrgId)
        .eq("role", "admin");

      if (adminCountError) {
        return jsonResponse({ error: adminCountError.message }, 400);
      }

      if ((adminCount ?? 0) <= 1) {
        return jsonResponse(
          { error: "Nao e permitido remover o unico admin da organizacao" },
          400,
        );
      }
    }

    const { error: removeMembershipError } = await adminClient
      .from("organization_members")
      .delete()
      .eq("organization_id", currentOrgId)
      .eq("user_id", targetUserId);

    if (removeMembershipError) {
      return jsonResponse({ error: removeMembershipError.message }, 400);
    }

    const { data: remainingMemberships, error: remainingError } = await adminClient
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", targetUserId)
      .limit(1);

    if (remainingError) {
      return jsonResponse({ error: remainingError.message }, 400);
    }

    const hasOtherMemberships = (remainingMemberships ?? []).length > 0;

    if (hasOtherMemberships) {
      await adminClient
        .from("profiles")
        .update({ current_organization_id: (remainingMemberships ?? [])[0].organization_id })
        .eq("user_id", targetUserId)
        .eq("current_organization_id", currentOrgId);

      return jsonResponse({
        success: true,
        deletedGlobally: false,
        message: "Usuario removido apenas da organizacao atual",
      });
    }

    await adminClient
      .from("oficios")
      .update({ created_by: null })
      .eq("created_by", targetUserId);

    await adminClient
      .from("user_roles")
      .delete()
      .eq("user_id", targetUserId);

    await adminClient
      .from("profiles")
      .delete()
      .eq("user_id", targetUserId);

    const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(targetUserId);
    if (deleteAuthError) {
      return jsonResponse({ error: deleteAuthError.message }, 400);
    }

    return jsonResponse({
      success: true,
      deletedGlobally: true,
      message: "Usuario removido de todas as organizacoes e excluido",
    });
  } catch (error: unknown) {
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Erro ao remover usuario" },
      500,
    );
  }
});