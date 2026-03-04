import { useAuth } from "@/hooks/useAuth";
import { FileText, LogOut, PlusCircle, List, Settings, Users } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
 
 interface LayoutProps {
   children: React.ReactNode;
 }
 
 export function Layout({ children }: LayoutProps) {
   const { user, signOut, isAdmin } = useAuth();
   const location = useLocation();
 
   const isActive = (path: string) => location.pathname === path;
 
   return (
     <div className="min-h-screen flex flex-col bg-background">
       {/* Header institucional */}
       <header className="header-institucional py-3 sticky top-0 z-50">
         <div className="container max-w-6xl mx-auto px-4">
           <div className="flex items-center justify-between">
             <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
               <div className="p-2 rounded-lg bg-primary text-primary-foreground">
                 <FileText className="w-5 h-5" />
               </div>
               <div>
                 <h1 className="text-base font-semibold text-foreground leading-tight">
                   Controle Formal de Ofícios
                 </h1>
                 <p className="text-xs text-muted-foreground">
                   Numeração Sequencial Imutável
                 </p>
               </div>
             </Link>
 
            <nav className="flex items-center gap-2">
              <Link to="/">
                <Button
                  variant={isActive("/") ? "secondary" : "ghost"}
                  size="sm"
                  className="gap-2"
                >
                  <List className="w-4 h-4" />
                  <span className="hidden sm:inline">Ofícios</span>
                </Button>
              </Link>
              <Link to="/novo">
                <Button
                  variant={isActive("/novo") ? "secondary" : "ghost"}
                  size="sm"
                  className="gap-2"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">Novo Ofício</span>
                </Button>
              </Link>
              {isAdmin && (
                <>
                  <Link to="/configuracoes/ia">
                    <Button
                      variant={isActive("/configuracoes/ia") ? "secondary" : "ghost"}
                      size="sm"
                      className="gap-2"
                    >
                      <Settings className="w-4 h-4" />
                      <span className="hidden sm:inline">Configurações</span>
                    </Button>
                  </Link>
                  <Link to="/configuracoes/usuarios">
                    <Button
                      variant={isActive("/configuracoes/usuarios") ? "secondary" : "ghost"}
                      size="sm"
                      className="gap-2"
                    >
                      <Users className="w-4 h-4" />
                      <span className="hidden sm:inline">Usuários</span>
                    </Button>
                  </Link>
                </>
              )}
              <div className="w-px h-6 bg-border mx-1" />
               <div className="flex items-center gap-3">
                 <span className="text-xs text-muted-foreground hidden md:block truncate max-w-[150px]">
                   {user?.email}
                 </span>
                 <Button
                   variant="ghost"
                   size="sm"
                   onClick={signOut}
                   className="gap-2 text-muted-foreground hover:text-destructive"
                 >
                   <LogOut className="w-4 h-4" />
                   <span className="hidden sm:inline">Sair</span>
                 </Button>
               </div>
             </nav>
           </div>
         </div>
       </header>
 
       {/* Conteúdo principal */}
       <main className="flex-1 container max-w-6xl mx-auto px-4 py-6">
         {children}
       </main>
 
       {/* Footer */}
       <footer className="border-t border-border py-4 mt-auto">
         <div className="container max-w-6xl mx-auto px-4">
           <p className="text-xs text-muted-foreground text-center">
             Sistema institucional de controle de ofícios • Numeração automática e imutável
           </p>
         </div>
       </footer>
     </div>
   );
 }