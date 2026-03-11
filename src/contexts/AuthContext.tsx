import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AppRole = "admin" | "user";
type OrgRole = "admin" | "member";

interface OrganizationOption {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  isAdmin: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  isAuthenticated: boolean;
  needsPasswordSetup: boolean;
  clearPasswordSetup: () => void;
  organizations: OrganizationOption[];
  currentOrganizationId: string | null;
  currentOrganizationName: string | null;
  switchOrganization: (organizationId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const initialHash = window.location.hash;

export function AuthProvider({ children }: { children: ReactNode }) {
  const fromTable = (table: string) => supabase.from(table as never);
  const callRpc = (fn: string, args?: Record<string, unknown>) =>
    supabase.rpc(fn as never, args as never);

  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [currentOrganizationId, setCurrentOrganizationId] = useState<string | null>(null);
  const [currentOrganizationName, setCurrentOrganizationName] = useState<string | null>(null);
  const [currentOrgRole, setCurrentOrgRole] = useState<OrgRole | null>(null);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(() => {
    if (sessionStorage.getItem("needsPasswordSetup") === "true") {
      return true;
    }

    const hashLower = initialHash.toLowerCase();
    if (hashLower.includes("type=invite") || hashLower.includes("type=recovery")) {
      sessionStorage.setItem("needsPasswordSetup", "true");
      return true;
    }

    return false;
  });

  const fetchRole = async (userId: string) => {
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .limit(1)
      .maybeSingle();

    setRole((data?.role as AppRole) ?? "user");
  };

  const fetchOrganizations = async (userId: string) => {
    const { data: profileData } = await fromTable("profiles")
      .select("current_organization_id")
      .eq("user_id", userId)
      .maybeSingle();

    const currentOrgId =
      (profileData as { current_organization_id?: string | null } | null)?.current_organization_id ??
      null;
    setCurrentOrganizationId(currentOrgId);

    const { data: memberships } = await fromTable("organization_members")
      .select("organization_id, role")
      .eq("user_id", userId);

    const membershipRows = (memberships || []) as Array<{
      organization_id: string;
      role: OrgRole;
    }>;

    if (membershipRows.length === 0) {
      setOrganizations([]);
      setCurrentOrganizationName(null);
      setCurrentOrgRole(null);
      return;
    }

    const organizationIds = membershipRows.map((m) => m.organization_id);

    const { data: orgRows } = await fromTable("organizations")
      .select("id, name, slug")
      .in("id", organizationIds);

    const orgMap = new Map<string, { name: string; slug: string }>();
    for (const org of (orgRows || []) as Array<{ id: string; name: string; slug: string }>) {
      orgMap.set(org.id, { name: org.name, slug: org.slug });
    }

    const merged = membershipRows
      .map((m) => {
        const orgInfo = orgMap.get(m.organization_id);
        if (!orgInfo) return null;

        return {
          id: m.organization_id,
          name: orgInfo.name,
          slug: orgInfo.slug,
          role: m.role,
        } satisfies OrganizationOption;
      })
      .filter((item): item is OrganizationOption => !!item)
      .sort((a, b) => a.name.localeCompare(b.name));

    setOrganizations(merged);

    const selectedOrg = merged.find((o) => o.id === currentOrgId) || merged[0] || null;
    setCurrentOrganizationName(selectedOrg?.name ?? null);
    setCurrentOrgRole(selectedOrg?.role ?? null);

    if (!currentOrgId && selectedOrg) {
      setCurrentOrganizationId(selectedOrg.id);
    }
  };

  const refreshAuthState = async (userId: string) => {
    await Promise.all([fetchRole(userId), fetchOrganizations(userId)]);
  };

  const clearPasswordSetup = () => {
    setNeedsPasswordSetup(false);
    sessionStorage.removeItem("needsPasswordSetup");
  };

  const clearOrgState = () => {
    setOrganizations([]);
    setCurrentOrganizationId(null);
    setCurrentOrganizationName(null);
    setCurrentOrgRole(null);
  };

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (event === "PASSWORD_RECOVERY") {
        setNeedsPasswordSetup(true);
        sessionStorage.setItem("needsPasswordSetup", "true");
      }

      if (nextSession?.user) {
        setTimeout(() => {
          refreshAuthState(nextSession.user.id).finally(() => setLoading(false));
        }, 0);
      } else {
        setRole(null);
        clearOrgState();
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setUser(initialSession?.user ?? null);

      if (initialSession?.user) {
        refreshAuthState(initialSession.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const switchOrganization = async (organizationId: string) => {
    const { error } = await callRpc("set_current_organization", {
      p_organization_id: organizationId,
    });

    if (error) {
      throw error;
    }

    setCurrentOrganizationId(organizationId);

    const selectedOrg = organizations.find((org) => org.id === organizationId) || null;
    setCurrentOrganizationName(selectedOrg?.name ?? null);
    setCurrentOrgRole(selectedOrg?.role ?? null);
  };

  const signOut = async () => {
    clearPasswordSetup();
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        isAdmin: role === "admin" || currentOrgRole === "admin",
        loading,
        signOut,
        isAuthenticated: !!session,
        needsPasswordSetup,
        clearPasswordSetup,
        organizations,
        currentOrganizationId,
        currentOrganizationName,
        switchOrganization,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}