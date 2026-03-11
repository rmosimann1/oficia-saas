import { useAuth } from "@/hooks/useAuth";
import { FileText, LogOut, PlusCircle, List, Settings, Users, Building2 } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const {
    user,
    signOut,
    isAdmin,
    organizations,
    currentOrganizationId,
    currentOrganizationName,
    switchOrganization,
  } = useAuth();
  const location = useLocation();
  const { toast } = useToast();

  const isActive = (path: string) => location.pathname === path;

  const handleOrgChange = async (organizationId: string) => {
    try {
      await switchOrganization(organizationId);
      toast({
        title: "Organização alterada",
        description: "A listagem foi atualizada para a organização selecionada.",
      });

      window.location.reload();
    } catch (error) {
      console.error("Erro ao trocar organização:", error);
      toast({
        variant: "destructive",
        title: "Erro ao trocar organização",
        description: "Não foi possível alterar a organização atual.",
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="header-institucional py-3 sticky top-0 z-50">
        <div className="container max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity min-w-0">
              <div className="p-2 rounded-lg bg-primary text-primary-foreground">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-foreground leading-tight">
                  OficIA
                </h1>
                <p className="text-xs text-muted-foreground">
                  Gestão e criação de ofícios com IA
                </p>
              </div>
            </Link>

            <nav className="flex items-center gap-2 flex-wrap justify-end">
              {organizations.length > 1 && (
                <div className="hidden lg:flex items-center gap-2 mr-2">
                  <Building2 className="w-4 h-4 text-muted-foreground" />
                  <Select value={currentOrganizationId ?? undefined} onValueChange={handleOrgChange}>
                    <SelectTrigger className="h-8 w-[210px]">
                      <SelectValue placeholder={currentOrganizationName ?? "Selecionar organização"} />
                    </SelectTrigger>
                    <SelectContent>
                      {organizations.map((org) => (
                        <SelectItem key={org.id} value={org.id}>
                          {org.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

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
                <span className="text-xs text-muted-foreground hidden md:block truncate max-w-[180px]">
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

          {organizations.length > 1 && (
            <div className="lg:hidden mt-3 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-muted-foreground" />
              <Select value={currentOrganizationId ?? undefined} onValueChange={handleOrgChange}>
                <SelectTrigger className="h-8 w-full">
                  <SelectValue placeholder={currentOrganizationName ?? "Selecionar organização"} />
                </SelectTrigger>
                <SelectContent>
                  {organizations.map((org) => (
                    <SelectItem key={org.id} value={org.id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 container max-w-6xl mx-auto px-4 py-6">
        {children}
      </main>

      <footer className="border-t border-border py-4 mt-auto">
        <div className="container max-w-6xl mx-auto px-4">
          <p className="text-xs text-muted-foreground text-center">
            OficIA - Sistema para controle de ofícios com numeração automática e criação de textos com IA
          </p>
        </div>
      </footer>
    </div>
  );
}