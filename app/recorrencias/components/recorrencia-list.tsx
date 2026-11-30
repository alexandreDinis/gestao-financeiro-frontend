"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CalendarPlus,
  Check,
  Edit2,
  Repeat,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { api } from "@/lib/axios";
import { toast } from "@/lib/toast";
import { useRecorrencias, useDeleteRecorrencia } from "@/hooks/use-recorrencias";
import { usePrivacy } from "@/hooks/use-privacy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatCurrency as rawFormatCurrency } from "@/lib/utils";

interface RecorrenciaListProps {
  onEdit?: (recorrencia: any) => void;
}

type TabFilter = "DESPESA" | "RECEITA" | "TODAS";
type StatusFilter = "ATIVAS" | "INATIVAS" | "TODAS";
type ValueKindFilter = "TODOS" | "FIXO" | "ESTIMATIVA";
type QuinzenaFilter = "TODAS" | "Q1" | "Q2";
type SortBy = "DIA" | "VALOR" | "NOME";

interface NormalizedRecorrencia {
  raw: any;
  id: number;
  descricao: string;
  valor: number;
  diaVencimento: number;
  tipo: "DESPESA" | "RECEITA";
  ativa: boolean;
  valorVariavel: boolean;
  periodicidade: string;
  categoriaId: number | null;
  categoriaNome: string;
  contaId: number | null;
  contaNome: string;
}

const PERIODICIDADE_LABELS: Record<string, string> = {
  MENSAL: "Mensal",
  SEMANAL: "Semanal",
  QUINZENAL: "Quinzenal",
  BIMESTRAL: "Bimestral",
  TRIMESTRAL: "Trimestral",
  SEMESTRAL: "Semestral",
  ANUAL: "Anual",
};

function normalizeRecorrencia(rec: any): NormalizedRecorrencia {
  const ativa =
    rec.ativa !== undefined && rec.ativa !== null
      ? Boolean(rec.ativa)
      : String(rec.status || "ATIVA").toUpperCase() === "ATIVA";

  const tipoRaw = String(rec.tipo || "DESPESA").toUpperCase();
  const tipo: "DESPESA" | "RECEITA" = tipoRaw === "RECEITA" ? "RECEITA" : "DESPESA";

  return {
    raw: rec,
    id: Number(rec.id),
    descricao: rec.descricao || "Sem descrição",
    valor: Number(rec.valor) || 0,
    diaVencimento: Number(rec.diaVencimento) || 1,
    tipo,
    ativa,
    valorVariavel: Boolean(rec.valorVariavel),
    periodicidade: String(rec.periodicidade || "MENSAL").toUpperCase(),
    categoriaId: rec.categoriaId ?? rec.categoria?.id ?? null,
    categoriaNome: rec.categoriaNome || rec.categoria?.nome || "Sem categoria",
    contaId: rec.contaId ?? rec.conta?.id ?? null,
    contaNome: rec.contaNome || rec.conta?.nome || "Sem conta",
  };
}

export function RecorrenciaList({ onEdit }: RecorrenciaListProps) {
  const queryClient = useQueryClient();
  const { privacyMode } = usePrivacy();
  const { data: recorrenciasRaw, isLoading, isError } = useRecorrencias();
  const deleteMutation = useDeleteRecorrencia();

  const materializarMutation = useMutation({
    mutationFn: async (id: number) => {
      const now = new Date();
      const ref = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      await api.post(`/recorrencias/${id}/materializar?referencia=${ref}`);
    },
    onSuccess: () => {
      toast.success(
        "Lançamento gerado",
        "A conta deste mês foi materializada em Contas a Pagar."
      );
      queryClient.invalidateQueries({ queryKey: ["vencimentos-todos"] });
      queryClient.invalidateQueries({ queryKey: ["transacoes"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-v2"] });
    },
    onError: () => {
      toast.error(
        "Aviso",
        "Não foi possível gerar agora (ela pode já existir neste mês)."
      );
    },
  });

  const { data: categoriasData } = useQuery<any>({
    queryKey: ["categorias"],
    queryFn: async () => {
      const { data } = await api.get("/categorias");
      return data.data;
    },
  });
  const categorias = Array.isArray(categoriasData) ? categoriasData : [];

  const [tab, setTab] = useState<TabFilter>("DESPESA");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ATIVAS");
  const [kindFilter, setKindFilter] = useState<ValueKindFilter>("TODOS");
  const [quinzena, setQuinzena] = useState<QuinzenaFilter>("TODAS");
  const [selectedCategories, setSelectedCategories] = useState<Set<number>>(new Set());
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("DIA");

  const formatMoney = (value: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(value);

  const items: NormalizedRecorrencia[] = useMemo(() => {
    const arr = Array.isArray(recorrenciasRaw) ? recorrenciasRaw : [];
    return arr.map(normalizeRecorrencia);
  }, [recorrenciasRaw]);

  // KPIs consolidados (somente ativas, separando corretamente DESPESA vs RECEITA)
  const metrics = useMemo(() => {
    const despAtivas = items.filter((i) => i.tipo === "DESPESA" && i.ativa);
    const recAtivas = items.filter((i) => i.tipo === "RECEITA" && i.ativa);

    const totalDespMes = despAtivas.reduce((acc, i) => acc + i.valor, 0);
    const totalFixoExato = despAtivas
      .filter((i) => !i.valorVariavel)
      .reduce((acc, i) => acc + i.valor, 0);
    const totalEstimativas = despAtivas
      .filter((i) => i.valorVariavel)
      .reduce((acc, i) => acc + i.valor, 0);

    const totalRecMes = recAtivas.reduce((acc, i) => acc + i.valor, 0);
    const saldoFixoLivre = totalRecMes - totalDespMes;
    const compPct =
      totalRecMes > 0
        ? Math.min(100, Math.round((totalDespMes / totalRecMes) * 100))
        : 0;

    // Quinzenas (Despesas ativas)
    const q1 = despAtivas.filter((i) => i.diaVencimento <= 15);
    const q2 = despAtivas.filter((i) => i.diaVencimento > 15);
    const q1Total = q1.reduce((acc, i) => acc + i.valor, 0);
    const q2Total = q2.reduce((acc, i) => acc + i.valor, 0);

    // Top 4 categorias de custo fixo ativo
    const byCat = new Map<string, number>();
    despAtivas.forEach((i) => {
      byCat.set(i.categoriaNome, (byCat.get(i.categoriaNome) || 0) + i.valor);
    });
    const topCats = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([nome, valor]) => ({
        nome,
        valor,
        pct: totalDespMes > 0 ? Math.round((valor / totalDespMes) * 100) : 0,
      }));

    return {
      despAtivasCount: despAtivas.length,
      recAtivasCount: recAtivas.length,
      totalDespMes,
      totalFixoExato,
      totalEstimativas,
      totalAnual: totalDespMes * 12,
      totalRecMes,
      saldoFixoLivre,
      compPct,
      q1Count: q1.length,
      q1Total,
      q2Count: q2.length,
      q2Total,
      topCats,
    };
  }, [items]);

  const toggleCategory = (catId: number) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const handleQuinzenaClick = (q: Exclude<QuinzenaFilter, "TODAS">) => {
    setQuinzena((prev) => {
      const next = prev === q ? "TODAS" : q;
      if (next !== "TODAS") setTab("DESPESA");
      return next;
    });
  };

  const hasActiveFilters =
    searchTerm.trim() !== "" ||
    statusFilter !== "ATIVAS" ||
    kindFilter !== "TODOS" ||
    quinzena !== "TODAS" ||
    selectedCategories.size > 0;

  const resetFilters = () => {
    setSearchTerm("");
    setStatusFilter("ATIVAS");
    setKindFilter("TODOS");
    setQuinzena("TODAS");
    setSelectedCategories(new Set());
  };

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = items.filter((i) => {
      if (tab !== "TODAS" && i.tipo !== tab) return false;
      if (statusFilter === "ATIVAS" && !i.ativa) return false;
      if (statusFilter === "INATIVAS" && i.ativa) return false;
      if (kindFilter === "FIXO" && i.valorVariavel) return false;
      if (kindFilter === "ESTIMATIVA" && !i.valorVariavel) return false;
      if (quinzena === "Q1" && i.diaVencimento > 15) return false;
      if (quinzena === "Q2" && i.diaVencimento <= 15) return false;
      if (selectedCategories.size > 0) {
        if (i.categoriaId === null || !selectedCategories.has(i.categoriaId)) {
          return false;
        }
      }
      if (
        q &&
        !i.descricao.toLowerCase().includes(q) &&
        !i.categoriaNome.toLowerCase().includes(q) &&
        !i.contaNome.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === "DIA") return [...list].sort((a, b) => a.diaVencimento - b.diaVencimento);
    if (sortBy === "VALOR") return [...list].sort((a, b) => b.valor - a.valor);
    return [...list].sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR"));
  }, [items, tab, statusFilter, kindFilter, quinzena, selectedCategories, searchTerm, sortBy]);

  const despTotalCount = useMemo(
    () => items.filter((i) => i.tipo === "DESPESA").length,
    [items]
  );
  const recTotalCount = useMemo(
    () => items.filter((i) => i.tipo === "RECEITA").length,
    [items]
  );

  if (isLoading) {
    return (
      <div className="glass-panel rounded-2xl border border-border/40 py-20 text-center text-sm text-muted-foreground">
        Carregando assinaturas e contas fixas...
      </div>
    );
  }

  if (isError) {
    return (
      <div className="glass-panel rounded-2xl border border-red-500/30 py-16 text-center text-sm text-red-400">
        Erro ao carregar recorrências. Tente novamente em instantes.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 4 KPIs Reais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* KPI 1: Custo Fixo Mensal */}
        <div className="glass-panel rounded-xl border border-red-500/20 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Custo Fixo Mensal
            </span>
            <span className="rounded-full border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[10.5px] font-bold text-red-400">
              {metrics.despAtivasCount}{" "}
              {metrics.despAtivasCount === 1 ? "ativa" : "ativas"}
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-red-300">
            {formatMoney(metrics.totalDespMes)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2 truncate tabular-nums">
            Fixo: {formatMoney(metrics.totalFixoExato)} · Est:{" "}
            {formatMoney(metrics.totalEstimativas)}
          </p>
        </div>

        {/* KPI 2: Impacto Anual */}
        <div className="glass-panel rounded-xl border border-border/50 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Impacto Anual (×12)
            </span>
            <span className="rounded-full border border-purple-500/25 bg-purple-500/10 px-2 py-0.5 text-[10.5px] font-bold text-purple-300">
              Projeção
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground">
            {formatMoney(metrics.totalAnual)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2 truncate">
            {metrics.topCats[0]
              ? `Maior peso: ${metrics.topCats[0].nome} (${metrics.topCats[0].pct}%)`
              : "Sem despesas fixas ativas"}
          </p>
        </div>

        {/* KPI 3: Receitas Fixas */}
        <div className="glass-panel rounded-xl border border-emerald-500/20 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Receitas Fixas / Mês
            </span>
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-bold text-emerald-400">
              {metrics.recAtivasCount}{" "}
              {metrics.recAtivasCount === 1 ? "ativa" : "ativas"}
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-emerald-400">
            {formatMoney(metrics.totalRecMes)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2">
            Entradas recorrentes ativas
          </p>
        </div>

        {/* KPI 4: Comprometimento Fixo */}
        <div className="glass-panel rounded-xl border border-border/50 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-foreground/75" />
              Comprometimento Fixo
            </span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10.5px] font-bold tabular-nums",
                metrics.compPct >= 70
                  ? "border-red-500/30 bg-red-500/10 text-red-400"
                  : metrics.compPct >= 50
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              )}
            >
              {metrics.compPct}%
            </span>
          </div>
          <p
            className={cn(
              "text-2xl font-extrabold tabular-nums",
              metrics.saldoFixoLivre >= 0 ? "text-emerald-400" : "text-red-400"
            )}
          >
            {formatMoney(metrics.saldoFixoLivre)}
          </p>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mt-2">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                metrics.compPct >= 70
                  ? "bg-red-500"
                  : metrics.compPct >= 50
                  ? "bg-amber-400"
                  : "bg-emerald-400"
              )}
              style={{ width: `${metrics.compPct}%` }}
            />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center justify-between">
            <span>Saldo livre após fixas</span>
            <span>{metrics.compPct}% da renda fixa</span>
          </p>
        </div>
      </div>

      {/* Insights: 1ª vs 2ª Quinzena + Top Categorias */}
      {metrics.despAtivasCount > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.25fr] gap-3">
          <div className="glass-panel rounded-xl border border-border/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Concentração por Quinzena (Despesas Ativas)
              </span>
              {quinzena !== "TODAS" ? (
                <button
                  type="button"
                  onClick={() => setQuinzena("TODAS")}
                  className="text-[11px] font-semibold text-foreground hover:underline"
                >
                  Limpar quinzena
                </button>
              ) : (
                <span className="text-[11px] text-muted-foreground">
                  Clique para filtrar
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuinzenaClick("Q1")}
                className={cn(
                  "rounded-xl border p-3 text-left transition-all",
                  quinzena === "Q1"
                    ? "border-white/50 bg-white/[0.08]"
                    : "border-border/50 bg-white/[0.02] hover:border-border"
                )}
              >
                <span className="block text-[11px] font-semibold text-muted-foreground">
                  1ª Quinzena (Dias 1–15)
                </span>
                <strong className="block text-base font-extrabold tabular-nums text-foreground mt-1">
                  {formatMoney(metrics.q1Total)}
                </strong>
                <span className="text-[10.5px] text-muted-foreground">
                  {metrics.q1Count} {metrics.q1Count === 1 ? "conta" : "contas"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleQuinzenaClick("Q2")}
                className={cn(
                  "rounded-xl border p-3 text-left transition-all",
                  quinzena === "Q2"
                    ? "border-white/50 bg-white/[0.08]"
                    : "border-border/50 bg-white/[0.02] hover:border-border"
                )}
              >
                <span className="block text-[11px] font-semibold text-muted-foreground">
                  2ª Quinzena (Dias 16–31)
                </span>
                <strong className="block text-base font-extrabold tabular-nums text-foreground mt-1">
                  {formatMoney(metrics.q2Total)}
                </strong>
                <span className="text-[10.5px] text-muted-foreground">
                  {metrics.q2Count} {metrics.q2Count === 1 ? "conta" : "contas"}
                </span>
              </button>
            </div>
          </div>

          <div className="glass-panel rounded-xl border border-border/50 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Peso por Categoria (Despesas Fixas Ativas)
              </span>
              <span className="text-[11px] text-muted-foreground">Mensal</span>
            </div>

            <div className="space-y-2.5">
              {metrics.topCats.map((cat) => (
                <div
                  key={cat.nome}
                  className="grid grid-cols-[120px_1fr_92px] items-center gap-3 text-xs"
                >
                  <span className="font-semibold text-foreground truncate">
                    {cat.nome}
                  </span>
                  <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-zinc-400 to-white"
                      style={{ width: `${cat.pct}%` }}
                    />
                  </div>
                  <span className="text-right font-bold tabular-nums text-muted-foreground">
                    {formatMoney(cat.valor)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Abas + Ordenação */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border/50 bg-black/40 p-1 w-fit flex-wrap">
          <button
            type="button"
            onClick={() => setTab("DESPESA")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-all",
              tab === "DESPESA"
                ? "bg-white/10 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ArrowDownRight className="h-4 w-4 text-red-400" />
            Despesas & Assinaturas
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
              {despTotalCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("RECEITA")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-all",
              tab === "RECEITA"
                ? "bg-white/10 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ArrowUpRight className="h-4 w-4 text-emerald-400" />
            Receitas Fixas
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
              {recTotalCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("TODAS")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-all",
              tab === "TODAS"
                ? "bg-white/10 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Todas
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
              {items.length}
            </span>
          </button>
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="h-9 rounded-lg border border-border/50 bg-black/50 px-3 text-xs font-semibold text-foreground outline-none focus:border-border"
        >
          <option value="DIA">Ordenar: Dia do vencimento</option>
          <option value="VALOR">Ordenar: Maior valor</option>
          <option value="NOME">Ordenar: A–Z</option>
        </select>
      </div>

      {/* Barra de Filtros Compacta */}
      <div className="glass-panel rounded-xl border border-border/50 p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por descrição, categoria ou conta..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-9 pl-9 bg-black/40 border-border/50 text-sm"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                className="h-9 border-border/50 bg-black/40 text-xs font-semibold"
              >
                <Tag className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                Categorias{" "}
                {selectedCategories.size > 0 && `(${selectedCategories.size})`}
              </Button>
            }
          />
          <DropdownMenuContent
            align="start"
            className="glass-panel border-border/40 w-56 max-h-72 overflow-y-auto"
          >
            <DropdownMenuLabel>Filtrar por Categoria</DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-border/30" />
            {categorias.map((cat: any) => {
              const isSelected = selectedCategories.has(cat.id);
              return (
                <DropdownMenuItem
                  key={cat.id}
                  onClick={(e) => {
                    e.preventDefault();
                    toggleCategory(cat.id);
                  }}
                  className="cursor-pointer flex items-center gap-2"
                >
                  <div
                    className={cn(
                      "w-4 h-4 flex items-center justify-center border rounded-sm",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground"
                    )}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </div>
                  <span className="truncate">{cat.nome}</span>
                </DropdownMenuItem>
              );
            })}
            {selectedCategories.size > 0 && (
              <>
                <DropdownMenuSeparator className="bg-border/30" />
                <DropdownMenuItem
                  className="cursor-pointer justify-center text-muted-foreground hover:text-foreground"
                  onClick={() => setSelectedCategories(new Set())}
                >
                  Limpar categorias
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="hidden lg:block h-5 w-px bg-border/50" />

        {/* Status chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "ATIVAS", label: "Ativas" },
              { value: "INATIVAS", label: "Inativas" },
              { value: "TODAS", label: "Todas" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => setStatusFilter(chip.value)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                statusFilter === chip.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "border-border/50 bg-transparent text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="hidden lg:block h-5 w-px bg-border/50" />

        {/* Tipo de valor chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "TODOS", label: "Todos valores" },
              { value: "FIXO", label: "Valor Fixo" },
              { value: "ESTIMATIVA", label: "Estimativa" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => setKindFilter(chip.value)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                kindFilter === chip.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "border-border/50 bg-transparent text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1 ml-auto"
          >
            <X className="h-3.5 w-3.5" />
            Limpar
          </Button>
        )}
      </div>

      {/* Lista Principal */}
      <div className="glass-panel rounded-2xl border border-border/50 overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <Repeat className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm font-semibold text-foreground">
              {hasActiveFilters
                ? "Nenhuma assinatura ou conta fixa encontrada com os filtros atuais."
                : "Nenhuma recorrência cadastrada nesta aba."}
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={resetFilters}
                className="mt-3 border-border/60 text-xs"
              >
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/35">
            {filteredList.map((rec) => (
              <div
                key={rec.id}
                className={cn(
                  "grid grid-cols-[54px_1fr_auto] md:grid-cols-[62px_1fr_130px_160px_138px] items-center gap-3.5 px-4 py-3.5 hover:bg-white/[0.025] transition-colors",
                  !rec.ativa && "opacity-60"
                )}
              >
                {/* Mini-calendário do Dia */}
                <div className="h-12 w-12 rounded-xl border border-border/60 bg-white/[0.03] flex flex-col items-center justify-center shrink-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                    Dia
                  </span>
                  <strong className="text-base font-black tabular-nums text-foreground leading-tight mt-0.5">
                    {String(rec.diaVencimento).padStart(2, "0")}
                  </strong>
                </div>

                {/* Descrição + Categoria + Conta */}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-foreground truncate">
                      {rec.descricao}
                    </span>
                    {!rec.ativa && (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        INATIVA
                      </span>
                    )}
                    {rec.periodicidade !== "MENSAL" && (
                      <span className="rounded-full border border-border/60 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        {PERIODICIDADE_LABELS[rec.periodicidade] || rec.periodicidade}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-0.5">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Tag className="h-3 w-3 opacity-70" />
                      {rec.categoriaNome}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Building2 className="h-3 w-3 opacity-70" />
                      {rec.contaNome}
                    </span>
                  </div>

                  {/* Mobile chips */}
                  <div className="flex md:hidden flex-wrap items-center gap-1.5 mt-2">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                        rec.valorVariavel
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                          : "border-blue-500/30 bg-blue-500/10 text-blue-300"
                      )}
                    >
                      {rec.valorVariavel ? "Estimativa" : "Valor Fixo"}
                    </span>
                  </div>
                </div>

                {/* Tipo de valor (Desktop) */}
                <div className="hidden md:flex items-center">
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap",
                      rec.valorVariavel
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        : "border-blue-500/30 bg-blue-500/10 text-blue-300"
                    )}
                  >
                    {rec.valorVariavel ? "Estimativa" : "Valor Fixo"}
                  </span>
                </div>

                {/* Valor mensal + anual */}
                <div className="text-right">
                  <div
                    className={cn(
                      "text-sm sm:text-base font-extrabold tabular-nums",
                      rec.tipo === "RECEITA" ? "text-emerald-400" : "text-red-300"
                    )}
                  >
                    {rec.tipo === "RECEITA" ? "+" : ""}
                    {formatMoney(rec.valor)}
                  </div>
                  <div className="text-[11px] text-muted-foreground tabular-nums">
                    {formatMoney(rec.valor * 12)}/ano
                  </div>
                </div>

                {/* Ações */}
                <div className="hidden md:flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => materializarMutation.mutate(rec.id)}
                    disabled={materializarMutation.isPending}
                    className="h-8 w-8 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10"
                    title="Gerar lançamento deste mês em Contas a Pagar"
                  >
                    <CalendarPlus className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onEdit?.(rec.raw)}
                    className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-white/10"
                    title="Editar recorrência"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm(`Deseja realmente excluir "${rec.descricao}"?`)) {
                        deleteMutation.mutate(rec.id);
                      }
                    }}
                    className="h-8 w-8 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                    title="Excluir recorrência"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
