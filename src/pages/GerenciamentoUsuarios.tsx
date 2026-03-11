import { useState } from "react";
import { Layout } from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users, UserPlus, Loader2, Mail, Shield, User, Trash2 } from "lucide-react";

interface OrgMemberRow {
  user_id: string;
  role: "admin" | "member";
}

interface ProfileRow {
  user_id: string;
  email: string | null;
  created_at: string;
}

export default function GerenciamentoUsuarios() {
  const { toast } = useToast();
  const { user, currentOrganizationId } = useAuth();
  const fromTable = (table: string) => supabase.from(table as never);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: users, isLoading, refetch } = useQuery({
    queryKey: ["admin-users", currentOrganizationId],
    queryFn: async () => {
      if (!currentOrganizationId) return [];

      const { data: members, error: membersError } = await fromTable("organization_members")
        .select("user_id, role")
        .eq("organization_id", currentOrganizationId);

      if (membersError) throw membersError;

      const memberRows = (members || []) as OrgMemberRow[];
      if (memberRows.length === 0) return [];

      const userIds = memberRows.map((m) => m.user_id);

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("user_id, email, created_at")
        .in("user_id", userIds);

      if (profilesError) throw profilesError;

      const profileMap = new Map(
        ((profiles || []) as ProfileRow[]).map((p) => [p.user_id, p]),
      );

      return memberRows
        .map((m) => {
          const profile = profileMap.get(m.user_id);
          return {
            user_id: m.user_id,
            role: m.role,
            email: profile?.email ?? "(sem e-mail)",
            created_at: profile?.created_at ?? new Date().toISOString(),
          };
        })
        .sort((a, b) => a.email.localeCompare(b.email));
    },
  });

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);

    try {
      const { data, error } = await supabase.functions.invoke("invite-user", {
        body: { email: inviteEmail.trim() },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const message = data?.linkedExistingUser
        ? `Usuario existente vinculado a organizacao com sucesso: ${inviteEmail}.`
        : `Convite enviado para ${inviteEmail}.`;

      toast({
        title: "Operacao concluida",
        description: message,
      });

      setInviteEmail("");
      setDialogOpen(false);
      refetch();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erro ao convidar";
      toast({
        variant: "destructive",
        title: "Erro ao convidar",
        description: message,
      });
    } finally {
      setInviting(false);
    }
  };

  const handleDelete = async (targetUserId: string) => {
    setDeletingId(targetUserId);
    try {
      const { data, error } = await supabase.functions.invoke("delete-user", {
        body: { targetUserId },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: "Usuario removido",
        description:
          data?.deletedGlobally === true
            ? "Usuario removido da organizacao e excluido globalmente."
            : "Usuario removido apenas da organizacao atual.",
      });
      refetch();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erro ao excluir usuario";
      toast({
        variant: "destructive",
        title: "Erro ao excluir",
        description: message,
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">
                Gerenciamento de Usuarios
              </h2>
              <p className="text-sm text-muted-foreground">
                Gerencie os usuarios da organizacao atual
              </p>
            </div>
          </div>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2" disabled={!currentOrganizationId}>
                <UserPlus className="w-4 h-4" />
                Convidar Usuario
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Convidar novo usuario</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleInvite} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="invite-email">E-mail do usuario</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="invite-email"
                      type="email"
                      placeholder="usuario@instituicao.gov.br"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="pl-10"
                      required
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    O usuario sera convidado ou vinculado a organizacao atual.
                  </p>
                </div>
                <Button type="submit" className="w-full" disabled={inviting}>
                  {inviting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4 mr-2" />
                      Confirmar
                    </>
                  )}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="card-formal">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Papel</TableHead>
                  <TableHead>Cadastro</TableHead>
                  <TableHead className="w-[80px]">Acoes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users?.map((u) => {
                  const isSelf = u.user_id === user?.id;
                  return (
                    <TableRow key={u.user_id}>
                      <TableCell className="font-medium">{u.email}</TableCell>
                      <TableCell>
                        <Badge
                          variant={u.role === "admin" ? "default" : "secondary"}
                          className="gap-1"
                        >
                          {u.role === "admin" ? (
                            <Shield className="w-3 h-3" />
                          ) : (
                            <User className="w-3 h-3" />
                          )}
                          {u.role === "admin" ? "Admin" : "Usuario"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(u.created_at).toLocaleDateString("pt-BR")}
                      </TableCell>
                      <TableCell>
                        {!isSelf && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                disabled={deletingId === u.user_id}
                              >
                                {deletingId === u.user_id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Remover usuario da organizacao
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  Tem certeza que deseja remover <strong>{u.email}</strong> da organizacao atual?
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDelete(u.user_id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Confirmar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {(!users || users.length === 0) && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="text-center text-muted-foreground py-8"
                    >
                      Nenhum usuario encontrado nesta organizacao.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </Layout>
  );
}