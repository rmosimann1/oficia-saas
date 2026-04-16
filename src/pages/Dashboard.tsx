import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { duplicarOficio } from "@/lib/oficio-duplication";
import {
  PlusCircle,
  Loader2,
  Inbox,
  Search,
  X,
  Filter,
  Eye,
  Copy,
  Circle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Oficio {
  id: string;
  numero: number;
  numero_formatado: string;
  tema: string;
  assunto: string;
  texto_final: string;
  assinatura: string;
  destinatario: string;
  remetente: string;
  meio_envio: "manual" | "email" | "correios" | "protocolo" | "whatsapp";
  data_criacao: string;
  documento_url: string | null;
  status: "em_elaboracao" | "aprovado" | "cancelado";
}

interface FiltersState {
  assunto: string;
  tema: string;
  assinatura: string;
  destinatario: string;
  remetente: string;
  numero: string;
  meioEnvio: string;
  status: "todos" | "em_elaboracao" | "aprovado" | "cancelado";
  dataInicio: string;
  dataFim: string;
}

type NumeroFilterParseResult =
  | { type: "lista"; values: number[] }
  | { type: "intervalo"; start: number; end: number }
  | { type: "error" };

const ITEMS_PER_PAGE = 10;
const MAX_VISIBLE_PAGES = 10;
const TIPO_OFICIO_PADRAO = "Inst.";

export default function Dashboard() {
  const [oficios, setOficios] = useState<Oficio[]>([]);
  const [loading, setLoading] = useState(true);
  const [duplicandoId, setDuplicandoId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const { toast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [filters, setFilters] = useState<FiltersState>({
    assunto: "",
    tema: "",
    assinatura: "",
    destinatario: "",
    remetente: "",
    numero: "",
    meioEnvio: "todos",
    status: "todos",
    dataInicio: "",
    dataFim: "",
  });

  useEffect(() => {
    fetchOficios(filters, 1);
  }, []);

  const handleFilterChange = (field: string, value: string) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const parseNumeroFiltro = (input: string): NumeroFilterParseResult => {
    const cleanInput = input.replace(/\s/g, "");

    if (cleanInput.includes(",")) {
      const parts = cleanInput.split(",");
      const numbers = parts.map((p) => parseInt(p, 10));
      if (numbers.some(isNaN)) return { type: "error" };
      return { type: "lista", values: numbers };
    }

    if (cleanInput.includes("-")) {
      const parts = cleanInput.split("-");
      if (parts.length !== 2) return { type: "error" };

      const start = parseInt(parts[0], 10);
      const end = parseInt(parts[1], 10);
      if (isNaN(start) || isNaN(end) || start > end) return { type: "error" };

      return { type: "intervalo", start, end };
    }

    const num = parseInt(cleanInput, 10);
    if (isNaN(num)) return { type: "error" };

    return { type: "lista", values: [num] };
  };

  const applyFilters = (query: any, customFilters: FiltersState, numeroResult: NumeroFilterParseResult | null) => {
    let nextQuery = query;

    if (customFilters.assunto) {
      nextQuery = nextQuery.ilike("assunto", `%${customFilters.assunto}%`);
    }

    if (customFilters.tema) {
      nextQuery = nextQuery.ilike("tema", `%${customFilters.tema}%`);
    }

    if (customFilters.assinatura) {
      nextQuery = nextQuery.ilike("assinatura", `%${customFilters.assinatura}%`);
    }

    if (customFilters.destinatario) {
      nextQuery = nextQuery.ilike("destinatario", `%${customFilters.destinatario}%`);
    }

    if (customFilters.remetente) {
      nextQuery = nextQuery.ilike("remetente", `%${customFilters.remetente}%`);
    }

    if (numeroResult?.type === "lista") {
      nextQuery = nextQuery.in("numero", numeroResult.values);
    }

    if (numeroResult?.type === "intervalo") {
      nextQuery = nextQuery.gte("numero", numeroResult.start).lte("numero", numeroResult.end);
    }

    if (customFilters.meioEnvio && customFilters.meioEnvio !== "todos") {
      nextQuery = nextQuery.eq("meio_envio", customFilters.meioEnvio as "manual" | "email" | "correios" | "protocolo" | "whatsapp");
    }

    if (customFilters.status && customFilters.status !== "todos") {
      nextQuery = nextQuery.eq("status", customFilters.status);
    }

    if (customFilters.dataInicio) {
      nextQuery = nextQuery.gte("data_criacao", `${customFilters.dataInicio}T00:00:00`);
    }

    if (customFilters.dataFim) {
      nextQuery = nextQuery.lte("data_criacao", `${customFilters.dataFim}T23:59:59`);
    }

    return nextQuery;
  };

  const fetchOficios = async (customFilters: FiltersState = filters, requestedPage = 1) => {
    setLoading(true);

    try {
      let numeroResult: NumeroFilterParseResult | null = null;

      if (customFilters.numero) {
        numeroResult = parseNumeroFiltro(customFilters.numero);

        if (numeroResult.type === "error") {
          toast({
            variant: "destructive",
            title: "Filtro de número inválido",
            description: "Use: 7,12,15 (lista) ou 1-20 (intervalo)",
          });
          setLoading(false);
          return;
        }
      }

      let countQuery = supabase
        .from("oficios")
        .select("*", { count: "exact", head: true });

      countQuery = applyFilters(countQuery, customFilters, numeroResult);

      const { count, error: countError } = await countQuery;
      if (countError) throw countError;

      const safeTotalCount = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(safeTotalCount / ITEMS_PER_PAGE));
      const safePage = Math.min(Math.max(1, requestedPage), totalPages);
      const from = (safePage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      let dataQuery = supabase
        .from("oficios")
        .select("*")
        .order("data_criacao", { ascending: false })
        .range(from, to);

      dataQuery = applyFilters(dataQuery, customFilters, numeroResult);

      const { data, error } = await dataQuery;
      if (error) throw error;

      setOficios((data || []) as Oficio[]);
      setTotalCount(safeTotalCount);
      setCurrentPage(safePage);
    } catch (error) {
      console.error("Erro ao carregar ofícios:", error);
      toast({
        variant: "destructive",
        title: "Erro ao carregar",
        description: "Não foi possível carregar a listagem de ofícios.",
      });
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = () => {
    const cleanFilters: FiltersState = {
      assunto: "",
      tema: "",
      assinatura: "",
      destinatario: "",
      remetente: "",
      numero: "",
      meioEnvio: "todos",
      status: "todos",
      dataInicio: "",
      dataFim: "",
    };

    setFilters(cleanFilters);
    fetchOficios(cleanFilters, 1);
  };

  const handleSearch = () => {
    fetchOficios(filters, 1);
  };

  const handlePageChange = (page: number) => {
    if (loading || page === currentPage) return;
    fetchOficios(filters, page);
  };

  const formatarDataLinha = (dataISO: string) =>
    new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(dataISO));

  const getStatusProps = (status: Oficio["status"]) => {
    if (status === "cancelado") {
      return {
        label: "Cancelado",
        className: "border-red-300 text-red-700 bg-red-100",
      };
    }

    if (status === "em_elaboracao") {
      return {
        label: "Em elaboração",
        className: "border-amber-300 text-amber-700 bg-amber-100",
      };
    }

    return {
      label: "Aprovado",
      className: "border-green-300 text-green-700 bg-green-100",
    };
  };

  const handleDuplicarOficio = async (oficio: Oficio) => {
    setDuplicandoId(oficio.id);
    try {
      const novoOficio = await duplicarOficio({
        oficio: {
          tema: oficio.tema,
          assunto: oficio.assunto,
          assinatura: oficio.assinatura,
          destinatario: oficio.destinatario,
          remetente: oficio.remetente,
          meio_envio: oficio.meio_envio,
          texto_final: oficio.texto_final,
        },
        emailUsuarioAtual: user?.email ?? null,
      });

      toast({
        title: "Ofício duplicado",
        description: `Novo registro criado: ${novoOficio.numero_formatado}.`,
      });

      navigate(`/oficio/${novoOficio.id}`);
    } catch (error) {
      console.error("Erro ao duplicar ofício:", error);
      toast({
        variant: "destructive",
        title: "Erro ao duplicar",
        description: "Não foi possível duplicar o ofício. Tente novamente.",
      });
    } finally {
      setDuplicandoId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / ITEMS_PER_PAGE));
  const startIndex = totalCount === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
  const endIndex = Math.min(currentPage * ITEMS_PER_PAGE, totalCount);

  const currentBlockStart = Math.floor((currentPage - 1) / MAX_VISIBLE_PAGES) * MAX_VISIBLE_PAGES + 1;
  const currentBlockEnd = Math.min(currentBlockStart + MAX_VISIBLE_PAGES - 1, totalPages);
  const visiblePages: number[] = [];

  for (let p = currentBlockStart; p <= currentBlockEnd; p += 1) {
    visiblePages.push(p);
  }

  return (
    <Layout>
      <div className="animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-semibold text-foreground">Ofícios Registrados</h2>
            <p className="text-muted-foreground text-sm mt-1">
              {loading
                ? "Carregando registros..."
                : totalCount === 0
                  ? "Nenhum registro encontrado"
                  : `${startIndex}-${endIndex} de ${totalCount} ofício${totalCount > 1 ? "s" : ""} registrado${totalCount > 1 ? "s" : ""}`}
            </p>
          </div>
          <Link to="/novo">
            <Button className="btn-institucional gap-2">
              <PlusCircle className="w-4 h-4" />
              Novo Ofício
            </Button>
          </Link>
        </div>

        <div className="card-formal mb-6 p-4">
          <div className="flex items-center gap-2 mb-4 text-primary">
            <Filter className="w-5 h-5" />
            <h3 className="font-medium">Filtrar Busca</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="assunto-filter">Assunto</Label>
              <Input
                id="assunto-filter"
                placeholder="Buscar por assunto..."
                value={filters.assunto}
                onChange={(e) => handleFilterChange("assunto", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tema-filter">Tema</Label>
              <Input
                id="tema-filter"
                placeholder="Buscar por tema..."
                value={filters.tema}
                onChange={(e) => handleFilterChange("tema", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="assinatura-filter">Assinatura</Label>
              <Input
                id="assinatura-filter"
                placeholder="Buscar assinatura..."
                value={filters.assinatura}
                onChange={(e) => handleFilterChange("assinatura", e.target.value)}
              />
            </div>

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
                  <SelectItem value="protocolo">Portal</SelectItem>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="destinatario-filter">Destinatário</Label>
              <Input
                id="destinatario-filter"
                placeholder="Buscar destinatário..."
                value={filters.destinatario}
                onChange={(e) => handleFilterChange("destinatario", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="remetente-filter">Remetente</Label>
              <Input
                id="remetente-filter"
                placeholder="Buscar remetente..."
                value={filters.remetente}
                onChange={(e) => handleFilterChange("remetente", e.target.value)}
              />
            </div>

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

            <div className="space-y-2">
              <Label htmlFor="status-filter">Status</Label>
              <Select
                value={filters.status}
                onValueChange={(value) => handleFilterChange("status", value)}
              >
                <SelectTrigger id="status-filter">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="em_elaboracao">
                    <span className="text-amber-700">Em elaboração</span>
                  </SelectItem>
                  <SelectItem value="aprovado">
                    <span className="text-green-700">Aprovado</span>
                  </SelectItem>
                  <SelectItem value="cancelado">
                    <span className="text-red-700">Cancelado</span>
                  </SelectItem>
                </SelectContent>
              </Select>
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

        {loading ? (
          <div className="loading-institucional">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm">Carregando ofícios...</p>
          </div>
        ) : totalCount === 0 ? (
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
          <>
            <div className="card-formal p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[96px]">Ações</TableHead>
                      <TableHead className="min-w-[100px]">Número</TableHead>
                      <TableHead className="min-w-[108px]">Data</TableHead>
                      <TableHead className="min-w-[220px]">Assunto</TableHead>
                      <TableHead className="min-w-[170px]">Destinatário</TableHead>
                      <TableHead className="min-w-[170px]">Remetente</TableHead>
                      <TableHead className="min-w-[70px]">Tipo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {oficios.map((oficio) => {
                      const statusProps = getStatusProps(oficio.status);
                      const isDuplicando = duplicandoId === oficio.id;

                      return (
                        <TableRow key={oficio.id}>
                          <TableCell>
                            <div className="flex gap-1">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Link to={`/oficio/${oficio.id}`}>
                                    <Button variant="ghost" size="icon" aria-label="Detalhes">
                                      <Eye className="w-4 h-4" />
                                    </Button>
                                  </Link>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Detalhes</p>
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Duplicar"
                                    onClick={() => handleDuplicarOficio(oficio)}
                                    disabled={isDuplicando}
                                  >
                                    {isDuplicando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Duplicar</p>
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex items-center justify-center rounded-md border px-2 py-1 text-sm font-semibold leading-none min-w-[76px] ${statusProps.className}`}
                            >
                              {oficio.numero_formatado}
                            </span>
                          </TableCell>
                          <TableCell>{formatarDataLinha(oficio.data_criacao)}</TableCell>
                          <TableCell className="max-w-[280px] truncate">{oficio.assunto}</TableCell>
                          <TableCell className="max-w-[220px] truncate">{oficio.destinatario}</TableCell>
                          <TableCell className="max-w-[220px] truncate">{oficio.remetente}</TableCell>
                          <TableCell>{TIPO_OFICIO_PADRAO}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Legenda:</span>
              <span className="inline-flex items-center gap-1.5">
                <Circle className="w-3 h-3 fill-amber-500 text-amber-500" />
                Em elaboração
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Circle className="w-3 h-3 fill-green-600 text-green-600" />
                Aprovado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Circle className="w-3 h-3 fill-red-600 text-red-600" />
                Cancelado
              </span>
            </div>

            {totalPages > 1 && (
              <div className="mt-4">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {visiblePages.map((page) => (
                    <Button
                      key={page}
                      variant={page === currentPage ? "default" : "ghost"}
                      size="sm"
                      onClick={() => handlePageChange(page)}
                      className="h-8 min-w-8 px-2"
                    >
                      {page}
                    </Button>
                  ))}

                  {currentBlockEnd < totalPages && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handlePageChange(currentBlockEnd + 1)}
                      className="h-8 px-3"
                    >
                      Mais
                    </Button>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-2 text-center">
                  {`${startIndex}-${endIndex} de ${totalCount} ofício${totalCount > 1 ? "s" : ""} registrado${totalCount > 1 ? "s" : ""}`}
                </p>
              </div>
            )}

            {totalPages <= 1 && (
              <p className="text-sm text-muted-foreground mt-4 text-center">
                {`${startIndex}-${endIndex} de ${totalCount} ofício${totalCount > 1 ? "s" : ""} registrado${totalCount > 1 ? "s" : ""}`}
              </p>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
