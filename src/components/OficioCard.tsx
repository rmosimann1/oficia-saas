 import { format } from "date-fns";
 import { ptBR } from "date-fns/locale";
 import { FileText, Download, User, Calendar, Send } from "lucide-react";
 import { Link } from "react-router-dom";
 import { Button } from "@/components/ui/button";
 
 interface OficioCardProps {
   id: string;
   numeroFormatado: string;
   assunto: string;
   destinatario: string;
   remetente: string;
   meioEnvio: string;
   dataCriacao: string;
   documentoUrl?: string | null;
 }
 
 const meioEnvioLabels: Record<string, string> = {
   manual: "Manual",
   email: "E-mail",
   correios: "Correios",
   protocolo: "Protocolo",
 };
 
 export function OficioCard({
   id,
   numeroFormatado,
   assunto,
   destinatario,
   remetente,
   meioEnvio,
   dataCriacao,
   documentoUrl,
 }: OficioCardProps) {
   const dataFormatada = format(new Date(dataCriacao), "dd 'de' MMMM 'de' yyyy, HH:mm", {
     locale: ptBR,
   });
 
   return (
     <div className="card-formal hover:shadow-md transition-shadow animate-fade-in">
       <div className="flex items-start justify-between gap-4 mb-4">
         <div className="flex items-center gap-3">
           <div className="p-2 rounded-lg bg-institucional-light">
             <FileText className="w-5 h-5 text-primary" />
           </div>
           <div>
             <span className="numero-oficio">{numeroFormatado}</span>
             <span className="badge-imutavel ml-2">Imutável</span>
           </div>
         </div>
         {documentoUrl && (
           <a href={documentoUrl} target="_blank" rel="noopener noreferrer">
             <Button variant="outline" size="sm" className="gap-2">
               <Download className="w-4 h-4" />
               PDF
             </Button>
           </a>
         )}
       </div>
 
       <h3 className="font-medium text-foreground mb-3 line-clamp-2">{assunto}</h3>
 
       <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
         <div className="flex items-center gap-2">
           <User className="w-4 h-4 flex-shrink-0" />
           <span className="truncate">Para: {destinatario}</span>
         </div>
         <div className="flex items-center gap-2">
           <Send className="w-4 h-4 flex-shrink-0" />
           <span>{meioEnvioLabels[meioEnvio] || meioEnvio}</span>
         </div>
         <div className="flex items-center gap-2 sm:col-span-2">
           <Calendar className="w-4 h-4 flex-shrink-0" />
           <span>{dataFormatada}</span>
         </div>
       </div>
 
       <div className="mt-4 pt-4 border-t border-border">
         <Link to={`/oficio/${id}`}>
           <Button variant="ghost" size="sm" className="w-full">
             Ver detalhes completos
           </Button>
         </Link>
       </div>
     </div>
   );
 }