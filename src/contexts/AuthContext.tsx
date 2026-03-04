import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AppRole = "admin" | "user";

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
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);


// Capture the hash ONCE at module load time, before Supabase replaces it
const initialHash = window.location.hash;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(() => {
    // Rehydrate from sessionStorage on mount
    if (sessionStorage.getItem("needsPasswordSetup") === "true") {
      return true;
    }
    // Check the initial URL hash for invite or recovery tokens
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

  const clearPasswordSetup = () => {
    setNeedsPasswordSetup(false);
    sessionStorage.removeItem("needsPasswordSetup");
  };

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setUser(session?.user ?? null);

      if (event === "PASSWORD_RECOVERY") {
        setNeedsPasswordSetup(true);
        sessionStorage.setItem("needsPasswordSetup", "true");
      }

      if (session?.user) {
        setTimeout(() => fetchRole(session.user.id), 0);
      } else {
        setRole(null);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchRole(session.user.id).then(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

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
        isAdmin: role === "admin",
        loading,
        signOut,
        isAuthenticated: !!session,
        needsPasswordSetup,
        clearPasswordSetup,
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
