import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/Layout";
import { OficioCard } from "@/components/OficioCard";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

import { Link } from "react-router-dom";
import { PlusCircle, FileText, Loader2, Inbox, Search, X, Filter } from "lucide-react"; // Adicionando ícones Search, X e Filter
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"; // Assumindo que existe, ou usar div com classes se não. 
// Para garantir, vou usar div com classes do card-formal se Card não existir, mas OficioForm usa Input/Select, então vou usar primitives.
// Melhor não arriscar imports que não vi (Card). Vou usar div className="card-formal".

interface Oficio {
  id: string;
  numero_formatado: string;
  tema: string;
  assunto: string;
  destinatario: string;
  remetente: string;
  meio_envio: string;
  data_criacao: string;
  documento_url: string | null;
  status: "ativo" | "cancelado";
}

export default function Dashboard() {
  const [oficios, setOficios] = useState<Oficio[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  // Estado dos filtros
  const [filters, setFilters] = useState({
    assunto: "",
    tema: "",
    destinatario: "",
    remetente: "",
    numero: "",
    meioEnvio: "todos",
    dataInicio: "",
    dataFim: "",
  });

  // Função para atualizar filtros
  const handleFilterChange = (field: string, value: string) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const clearFilters = () => {
    setFilters({
      assunto: "",
      tema: "",
      destinatario: "",
      remetente: "",
      numero: "",
      meioEnvio: "todos",
      dataInicio: "",
      dataFim: "",
    });
    // Disparar busca limpa imediatamente
    fetchOficios({
      assunto: "",
      tema: "",
      destinatario: "",
      remetente: "",
      numero: "",
      meioEnvio: "todos",
      dataInicio: "",
      dataFim: "",
    });
  };

  useEffect(() => {
    fetchOficios();
  }, []);

  const fetchOficios = async (customFilters = filters) => {
    setLoading(true);
    try {
      let query = supabase
        .from("oficios")
        .select("*")
        .order("data_criacao", { ascending: false });

      // Aplicação dos filtros
      if (customFilters.assunto) {
        query = query.ilike("assunto", `%${customFilters.assunto}%`);
      }
      if (customFilters.tema) {
        query = query.ilike("tema", `%${customFilters.tema}%`);
      }
      if (customFilters.destinatario) {
        query = query.ilike("destinatario", `%${customFilters.destinatario}%`);
      }
      if (customFilters.remetente) {
        query = query.ilike("remetente", `%${customFilters.remetente}%`);
      }
      if (customFilters.numero) {
        const result = parseNumeroFiltro(customFilters.numero);
        if (result.type === "error") {
          toast({
            variant: "destructive",
            title: "Filtro de número inválido",
            description: "Use: 7,12,15 (lista) ou 1-20 (intervalo)",
          });
          setLoading(false);
          return;
        }

        if (result.type === "lista" && result.values) {
          query = query.in("numero", result.values);
        } else if (result.type === "intervalo" && result.start !== undefined && result.end !== undefined) {
          query = query.gte("numero", result.start).lte("numero", result.end);
        }
      }
      if (customFilters.meioEnvio && customFilters.meioEnvio !== "todos") {
        query = query.eq("meio_envio", customFilters.meioEnvio as "manual" | "email" | "correios" | "protocolo");
      }
      if (customFilters.dataInicio) {
        query = query.gte("data_criacao", `${customFilters.dataInicio}T00:00:00`);
      }
      if (customFilters.dataFim) {
        query = query.lte("data_criacao", `${customFilters.dataFim}T23:59:59`);
      }

      const { data, error } = await query;

      if (error) throw error;
      setOficios((data || []) as Oficio[]);
    } catch (error) {
      console.error("Erro ao carregar ofícios:", error);
    } finally {
      setLoading(false);
    }
  };

  // Buscar ao clicar no botão de busca ou limpar
  const handleSearch = () => {
    fetchOficios();
  };

  const parseNumeroFiltro = (input: string): { type: "lista" | "intervalo" | "error"; values?: number[]; start?: number; end?: number } => {
    const cleanInput = input.replace(/\s/g, "");

    // Lista separada por vírgula
    if (cleanInput.includes(",")) {
      const parts = cleanInput.split(",");
      const numbers = parts.map((p) => parseInt(p, 10));
      if (numbers.some(isNaN)) return { type: "error" };
      return { type: "lista", values: numbers };
    }

    // Intervalo com traço
    if (cleanInput.includes("-")) {
      const parts = cleanInput.split("-");
      if (parts.length !== 2) return { type: "error" };
      const start = parseInt(parts[0], 10);
      const end = parseInt(parts[1], 10);
      if (isNaN(start) || isNaN(end) || start > end) return { type: "error" };
      return { type: "intervalo", start, end };
    }

    // Número único
    const num = parseInt(cleanInput, 10);
    if (isNaN(num)) return { type: "error" };
    return { type: "lista", values: [num] };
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

        {/* Área de Filtros */}
        <div className="card-formal mb-6 p-4">
          <div className="flex items-center gap-2 mb-4 text-primary">
            <Filter className="w-5 h-5" />
            <h3 className="font-medium">Filtrar Busca</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Assunto */}
            <div className="space-y-2">
              <Label htmlFor="assunto-filter">Assunto</Label>
              <Input
                id="assunto-filter"
                placeholder="Buscar por assunto..."
                value={filters.assunto}
                onChange={(e) => handleFilterChange("assunto", e.target.value)}
              />
            </div>

            {/* Tema */}
            <div className="space-y-2">
              <Label htmlFor="tema-filter">Tema</Label>
              <Input
                id="tema-filter"
                placeholder="Buscar por tema..."
                value={filters.tema}
                onChange={(e) => handleFilterChange("tema", e.target.value)}
              />
            </div>

            {/* Número */}
            <div className="space-y-2">
              <Label htmlFor="numero-filter">Número</Label>
              <Input
                id="numero-filter"
                type="text"
                placeholder="Ex: 7,12,15 ou 1-20"
                value={filters.numero}
                onChange={(e) => handleFilterChange("numero", e.target.value)}
              />
            </div>

            {/* Meio de Envio */}
            <div className="space-y-2">
              <Label htmlFor="meio-filter">Meio de Envio</Label>
              <Select
                value={filters.meioEnvio}
                onValueChange={(value) => handleFilterChange("meioEnvio", value)}
              >
                <SelectTrigger id="meio-filter">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                  <SelectItem value="email">E-mail</SelectItem>
                  <SelectItem value="correios">Correios</SelectItem>
                  <SelectItem value="protocolo">Protocolo</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Destinatário */}
            <div className="space-y-2">
              <Label htmlFor="destinatario-filter">Destinatário</Label>
              <Input
                id="destinatario-filter"
                placeholder="Buscar destinatário..."
                value={filters.destinatario}
                onChange={(e) => handleFilterChange("destinatario", e.target.value)}
              />
            </div>

            {/* Remetente */}
            <div className="space-y-2">
              <Label htmlFor="remetente-filter">Remetente</Label>
              <Input
                id="remetente-filter"
                placeholder="Buscar remetente..."
                value={filters.remetente}
                onChange={(e) => handleFilterChange("remetente", e.target.value)}
              />
            </div>

            {/* Período (Data Início e Fim agrupadas visualmente) */}
            <div className="space-y-2 lg:col-span-1">
              <Label>Data de Criação</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={filters.dataInicio}
                  onChange={(e) => handleFilterChange("dataInicio", e.target.value)}
                  className="w-full"
                />
                <span className="text-muted-foreground">-</span>
                <Input
                  type="date"
                  value={filters.dataFim}
                  onChange={(e) => handleFilterChange("dataFim", e.target.value)}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-border">
            <Button variant="outline" onClick={clearFilters} className="gap-2">
              <X className="w-4 h-4" />
              Limpar Filtros
            </Button>
            <Button onClick={handleSearch} className="gap-2 btn-institucional">
              <Search className="w-4 h-4" />
              Buscar Ofícios
            </Button>
          </div>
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
              Nenhum ofício encontrado
            </h3>
            <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
              Tente ajustar os filtros da busca ou limpe-os para ver todos os registros.
            </p>
            <div className="flex gap-4 justify-center">
              <Button variant="outline" onClick={clearFilters}>
                Limpar Busca
              </Button>
              <Link to="/novo">
                <Button className="btn-institucional gap-2">
                  <PlusCircle className="w-4 h-4" />
                  Novo Ofício
                </Button>
              </Link>
            </div>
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
                status={oficio.status}
              />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}