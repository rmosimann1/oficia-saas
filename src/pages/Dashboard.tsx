 import { useEffect, useState } from "react";
 import { supabase } from "@/integrations/supabase/client";
 import { Layout } from "@/components/Layout";
 import { OficioCard } from "@/components/OficioCard";
 import { Button } from "@/components/ui/button";
 import { Link } from "react-router-dom";
 import { PlusCircle, FileText, Loader2, Inbox } from "lucide-react";
 
 interface Oficio {
   id: string;
   numero_formatado: string;
   assunto: string;
   destinatario: string;
   remetente: string;
   meio_envio: string;
   data_criacao: string;
   documento_url: string | null;
 }
 
 export default function Dashboard() {
   const [oficios, setOficios] = useState<Oficio[]>([]);
   const [loading, setLoading] = useState(true);
 
   useEffect(() => {
     fetchOficios();
   }, []);
 
   const fetchOficios = async () => {
     try {
       const { data, error } = await supabase
         .from("oficios")
         .select("*")
         .order("data_criacao", { ascending: false });
 
       if (error) throw error;
       setOficios(data || []);
     } catch (error) {
       console.error("Erro ao carregar ofícios:", error);
     } finally {
       setLoading(false);
     }
   };
 
   return (
     <Layout>
       <div className="animate-fade-in">
         {/* Header da página */}
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
           <div>
             <h2 className="text-xl font-semibold text-foreground">Ofícios Registrados</h2>
             <p className="text-muted-foreground text-sm mt-1">
               {oficios.length} registro{oficios.length !== 1 ? "s" : ""} encontrado{oficios.length !== 1 ? "s" : ""}
             </p>
           </div>
           <Link to="/novo">
             <Button className="btn-institucional gap-2">
               <PlusCircle className="w-4 h-4" />
               Novo Ofício
             </Button>
           </Link>
         </div>
 
         {/* Lista de ofícios */}
         {loading ? (
           <div className="loading-institucional">
             <Loader2 className="w-8 h-8 animate-spin text-primary" />
             <p className="text-sm">Carregando ofícios...</p>
           </div>
         ) : oficios.length === 0 ? (
           <div className="card-formal text-center py-12">
             <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
               <Inbox className="w-8 h-8 text-muted-foreground" />
             </div>
             <h3 className="text-lg font-medium text-foreground mb-2">
               Nenhum ofício registrado
             </h3>
             <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
               Crie seu primeiro ofício para começar a usar o sistema de numeração sequencial automática.
             </p>
             <Link to="/novo">
               <Button className="btn-institucional gap-2">
                 <PlusCircle className="w-4 h-4" />
                 Criar Primeiro Ofício
               </Button>
             </Link>
           </div>
         ) : (
           <div className="grid gap-4 md:grid-cols-2">
             {oficios.map((oficio) => (
               <OficioCard
                 key={oficio.id}
                 id={oficio.id}
                 numeroFormatado={oficio.numero_formatado}
                 assunto={oficio.assunto}
                 destinatario={oficio.destinatario}
                 remetente={oficio.remetente}
                 meioEnvio={oficio.meio_envio}
                 dataCriacao={oficio.data_criacao}
                 documentoUrl={oficio.documento_url}
               />
             ))}
           </div>
         )}
       </div>
     </Layout>
   );
 }