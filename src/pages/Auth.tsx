 import { useState } from "react";
 import { useNavigate } from "react-router-dom";
 import { supabase } from "@/integrations/supabase/client";
 import { Button } from "@/components/ui/button";
 import { Input } from "@/components/ui/input";
 import { Label } from "@/components/ui/label";
 import { useToast } from "@/hooks/use-toast";
 import { FileText, Mail, Lock, ArrowRight, Loader2 } from "lucide-react";
 
 export default function Auth() {
   const [isLogin, setIsLogin] = useState(true);
   const [email, setEmail] = useState("");
   const [password, setPassword] = useState("");
   const [loading, setLoading] = useState(false);
   const navigate = useNavigate();
   const { toast } = useToast();
 
   const handleSubmit = async (e: React.FormEvent) => {
     e.preventDefault();
     setLoading(true);
 
     try {
       if (isLogin) {
         const { error } = await supabase.auth.signInWithPassword({
           email,
           password,
         });
         if (error) throw error;
         toast({
           title: "Autenticação realizada",
           description: "Bem-vindo ao sistema.",
         });
         navigate("/");
       } else {
         const { error } = await supabase.auth.signUp({
           email,
           password,
           options: {
             emailRedirectTo: `${window.location.origin}/`,
           },
         });
         if (error) throw error;
         toast({
           title: "Cadastro realizado",
           description: "Verifique seu e-mail para confirmar o cadastro.",
         });
       }
     } catch (error: any) {
       let message = "Ocorreu um erro. Tente novamente.";
       if (error.message?.includes("Invalid login credentials")) {
         message = "E-mail ou senha incorretos.";
       } else if (error.message?.includes("User already registered")) {
         message = "Este e-mail já está cadastrado.";
       } else if (error.message?.includes("Password should be at least")) {
         message = "A senha deve ter no mínimo 6 caracteres.";
       }
       toast({
         variant: "destructive",
         title: "Erro",
         description: message,
       });
     } finally {
       setLoading(false);
     }
   };
 
   return (
     <div className="min-h-screen flex flex-col bg-background">
       {/* Header institucional */}
       <header className="header-institucional py-4">
         <div className="container max-w-6xl mx-auto px-4">
           <div className="flex items-center gap-3">
             <div className="p-2 rounded-lg bg-primary text-primary-foreground">
               <FileText className="w-6 h-6" />
             </div>
             <div>
               <h1 className="text-lg font-semibold text-foreground">
                 Controle Formal de Ofícios
               </h1>
               <p className="text-xs text-muted-foreground">
                 Sistema de Numeração Sequencial
               </p>
             </div>
           </div>
         </div>
       </header>
 
       {/* Área de login */}
       <main className="flex-1 flex items-center justify-center p-4">
         <div className="w-full max-w-md animate-fade-in">
           <div className="card-formal">
             <div className="text-center mb-8">
               <h2 className="text-2xl font-semibold text-foreground mb-2">
                 {isLogin ? "Acessar Sistema" : "Criar Conta"}
               </h2>
               <p className="text-muted-foreground text-sm">
                 {isLogin
                   ? "Entre com suas credenciais para continuar"
                   : "Preencha os dados para criar sua conta"}
               </p>
             </div>
 
             <form onSubmit={handleSubmit} className="space-y-5">
               <div className="space-y-2">
                 <Label htmlFor="email" className="text-sm font-medium">
                   E-mail institucional
                 </Label>
                 <div className="relative">
                   <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                   <Input
                     id="email"
                     type="email"
                     placeholder="seu.email@instituicao.gov.br"
                     value={email}
                     onChange={(e) => setEmail(e.target.value)}
                     className="pl-10"
                     required
                   />
                 </div>
               </div>
 
               <div className="space-y-2">
                 <Label htmlFor="password" className="text-sm font-medium">
                   Senha
                 </Label>
                 <div className="relative">
                   <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                   <Input
                     id="password"
                     type="password"
                     placeholder="••••••••"
                     value={password}
                     onChange={(e) => setPassword(e.target.value)}
                     className="pl-10"
                     required
                     minLength={6}
                   />
                 </div>
               </div>
 
               <Button
                 type="submit"
                 className="w-full btn-institucional"
                 disabled={loading}
               >
                 {loading ? (
                   <>
                     <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                     Aguarde...
                   </>
                 ) : (
                   <>
                     {isLogin ? "Entrar" : "Criar conta"}
                     <ArrowRight className="w-4 h-4 ml-2" />
                   </>
                 )}
               </Button>
             </form>
 
             <div className="mt-6 pt-6 border-t border-border text-center">
               <button
                 type="button"
                 onClick={() => setIsLogin(!isLogin)}
                 className="text-sm text-primary hover:underline"
               >
                 {isLogin
                   ? "Não tem conta? Cadastre-se"
                   : "Já tem conta? Faça login"}
               </button>
             </div>
           </div>
 
           <p className="text-center text-xs text-muted-foreground mt-6">
             Sistema exclusivo para gestores institucionais autorizados
           </p>
         </div>
       </main>
     </div>
   );
 }