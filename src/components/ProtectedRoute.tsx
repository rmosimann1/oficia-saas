 import { useAuth } from "@/hooks/useAuth";
 import { Navigate } from "react-router-dom";
 import { Loader2 } from "lucide-react";
 
 interface ProtectedRouteProps {
   children: React.ReactNode;
 }
 
 export function ProtectedRoute({ children }: ProtectedRouteProps) {
   const { isAuthenticated, loading, needsPasswordSetup } = useAuth();
 
   if (loading) {
     return (
       <div className="min-h-screen flex items-center justify-center bg-background">
         <div className="flex flex-col items-center gap-4 text-muted-foreground">
           <Loader2 className="w-8 h-8 animate-spin text-primary" />
           <p className="text-sm">Verificando autenticação...</p>
         </div>
       </div>
     );
   }
 
  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  if (needsPasswordSetup) {
    return <Navigate to="/update-password" replace />;
  }
 
   return <>{children}</>;
 }