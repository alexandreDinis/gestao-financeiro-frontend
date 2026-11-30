"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  Flame,
  Lock,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useOrcamentosResumoQuery } from "../hooks/use-orcamentos-query";
import {
  useAtualizarOrcamentoMutation,
  useDeletarOrcamentoMutation,
  useSalvarLoteOrcamentosMutation,
} from "../hooks/use-orcamentos-mutation";
import { OrcamentosService } from "../services/orcamentos.service";
import { OrcamentoResumoResponse } from "../types";
import { OrcamentoFormDialog } from "./orcamento-form";
import { GerarOrcamentoDialog } from "./gerar-orcamento-dialog";
import { usePrivacy } from "@/hooks/use-privacy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn, formatCurrency as rawFormatCurrency } from "@/lib/utils";

interface OrcamentosListProps {
  mes: number;
  ano: number;
}

type StatusFilter = "ALL" | "OVER" | "WARN" | "OK";
type SortBy = "RISK" | "SPENT" | "LIMIT" | "NAME";

const ORIGEM_LABEL: Record<string, string> = {
  FIXA: "Fixa",
  DIVIDA: "Dívida",
  PARCELADO: "Parcelado",
};

export function OrcamentosList({ mes, ano }: OrcamentosListProps) {
  const { privacyMode } = usePrivacy();
  const { data: orcamentos = [], isLoading } = useOrcamentosResumoQuery(mes, ano);
  const atualizarMutation = useAtualizarOrcamentoMutation(mes, ano);
  const deletarMutation = useDeletarOrcamentoMutation(mes, ano);
  const salvarLoteMutation = useSalvarLoteOrcamentosMutation(mes, ano);

  const [formOpen, setFormOpen] = useState(false);
  const [gerarDialogOpen, setGerarDialogOpen] = useState(false);
  const [editingOrcamento, setEditingOrcamento] = useState<
    OrcamentoResumoResponse | undefined
  >();
  const [deleteTarget, setDeleteTarget] = useState<OrcamentoResumoResponse | null>(null);
  const [isCopyingPrev, setIsCopyingPrev] = useState(false);

  const [inlineEditId, setInlineEditId] = useState<number | null>(null);
  const [inlineValue, setInlineValue] = useState<string>("");

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("RISK");
  const [openDetails, setOpenDetails] = useState<Set<number>>(new Set());

  const formatMoney = (value: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(value);

  const monthTiming = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(ano, mes, 0).getDate();
    const isCurrentMonth =
      now.getMonth() + 1 === mes && now.getFullYear() === ano;
    const isPastMonth =
      ano < now.getFullYear() ||
      (ano === now.getFullYear() && mes < now.getMonth() + 1);

    const currentDay = isCurrentMonth
      ? now.getDate()
      : isPastMonth
      ? daysInMonth
      : 0;
    const daysRemaining = isCurrentMonth
      ? Math.max(1, daysInMonth - now.getDate() + 1)
      : isPastMonth
      ? 0
      : daysInMonth;
    const pacingPct = isCurrentMonth
      ? Math.round((currentDay / daysInMonth) * 100)
      : isPastMonth
      ? 100
      : 0;

    return {
      isCurrentMonth,
      isPastMonth,
      currentDay,
      daysInMonth,
      daysRemaining,
      pacingPct,
    };
  }, [mes, ano]);

  // KPIs consolidados em 2 Camadas (Fixo Real vs Variável Controlável)
  const metrics = useMemo(() => {
    const totalOrcado = orcamentos.reduce((acc, c) => acc + c.limite, 0);
    const totalFixo = orcamentos.reduce((acc, c) => acc + (c.gastoFixo || 0), 0);
    const totalVariavel = orcamentos.reduce(
      (acc, c) => acc + (c.gastoVariavel ?? Math.max(0, c.gasto - (c.gastoFixo || 0))),
      0
    );
    const totalGasto = totalFixo + totalVariavel;
    const totalMetaVariavel = Math.max(0, totalOrcado - totalFixo);
    const restanteGeral = totalOrcado - totalGasto;
    const percentualGeral = totalOrcado > 0 ? (totalGasto / totalOrcado) * 100 : 0;

    const overCount = orcamentos.filter((o) => o.percentual > 100).length;
    const warnCount = orcamentos.filter(
      (o) => o.percentual >= 70 && o.percentual <= 100
    ).length;
    const okCount = orcamentos.length - overCount - warnCount;

    const dailyBudget =
      restanteGeral > 0 && monthTiming.daysRemaining > 0
        ? restanteGeral / monthTiming.daysRemaining
        : 0;

    return {
      totalOrcado,
      totalFixo,
      totalVariavel,
      totalMetaVariavel,
      totalGasto,
      restanteGeral,
      percentualGeral,
      overCount,
      warnCount,
      okCount,
      dailyBudget,
    };
  }, [orcamentos, monthTiming.daysRemaining]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = orcamentos.filter((o) => {
      if (q && !o.categoriaNome.toLowerCase().includes(q)) return false;
      if (statusFilter === "OVER" && o.percentual <= 100) return false;
      if (statusFilter === "WARN" && (o.percentual < 70 || o.percentual > 100)) {
        return false;
      }
      if (statusFilter === "OK" && o.percentual >= 70) return false;
      return true;
    });

    if (sortBy === "RISK") return [...list].sort((a, b) => b.percentual - a.percentual);
    if (sortBy === "SPENT") return [...list].sort((a, b) => b.gasto - a.gasto);
    if (sortBy === "LIMIT") return [...list].sort((a, b) => b.limite - a.limite);
    return [...list].sort((a, b) =>
      a.categoriaNome.localeCompare(b.categoriaNome, "pt-BR")
    );
  }, [orcamentos, searchTerm, statusFilter, sortBy]);

  const handleEditModal = (orc: OrcamentoResumoResponse) => {
    setEditingOrcamento(orc);
    setFormOpen(true);
  };

  const handleCreateNew = () => {
    setEditingOrcamento(undefined);
    setFormOpen(true);
  };

  const startInlineEdit = (orc: OrcamentoResumoResponse) => {
    setInlineEditId(orc.orcamentoId);
    setInlineValue(String(orc.limite));
  };

  const commitInlineEdit = (orc: OrcamentoResumoResponse) => {
    const num = Number(inlineValue.replace(",", "."));
    setInlineEditId(null);
    if (!Number.isFinite(num) || num <= 0 || num === orc.limite) return;

    const pisoFixo = orc.gastoFixo || 0;
    if (num < pisoFixo) {
      toast.warning(
        `Atenção: o piso fixo contratado de ${orc.categoriaNome} neste mês já é ${rawFormatCurrency(pisoFixo)}.`
      );
    }

    atualizarMutation.mutate({
      id: orc.orcamentoId,
      request: {
        categoriaId: orc.categoriaId,
        mes,
        ano,
        limite: num,
      },
    });
  };

  const handleCopyPrevMonth = async () => {
    const prevMes = mes === 1 ? 12 : mes - 1;
    const prevAno = mes === 1 ? ano - 1 : ano;

    setIsCopyingPrev(true);
    try {
      const anteriores = await OrcamentosService.listar(prevMes, prevAno);
      if (!anteriores || anteriores.length === 0) {
        toast.info("Nenhum orçamento encontrado no mês anterior para copiar.");
        return;
      }

      salvarLoteMutation.mutate({
        mes,
        ano,
        orcamentos: anteriores.map((o) => ({
          categoriaId: o.categoria.id,
          limite: o.limite,
        })),
      });
    } catch {
      toast.error("Não foi possível buscar os orçamentos do mês anterior.");
    } finally {
      setIsCopyingPrev(false);
    }
  };

  const toggleDetails = (id: number) => {
    setOpenDetails((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="glass-panel rounded-2xl border border-border/40 py-20 text-center text-sm text-muted-foreground">
        Carregando métricas de orçamento...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 4 KPIs Consolidados em 2 Camadas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* KPI 1: Total Orçado */}
        <div className="glass-panel rounded-xl border border-border/50 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Orçado
            </span>
            <span className="rounded-full border border-border/60 bg-white/5 px-2 py-0.5 text-[10.5px] font-bold text-muted-foreground">
              {orcamentos.length} {orcamentos.length === 1 ? "meta" : "metas"}
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground">
            {formatMoney(metrics.totalOrcado)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2 tabular-nums">
            Fixo: <strong className="text-purple-300">{formatMoney(metrics.totalFixo)}</strong> · Var:{" "}
            <strong className="text-blue-300">{formatMoney(metrics.totalMetaVariavel)}</strong>
          </p>
        </div>

        {/* KPI 2: Comprometido Fixo Real */}
        <div className="glass-panel rounded-xl border border-purple-500/25 bg-purple-500/[0.03] p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1">
              <Lock className="h-3 w-3" />
              Fixos & Parcelas (Real)
            </span>
            <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10.5px] font-bold text-purple-300">
              Intocável
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-purple-300">
            {formatMoney(metrics.totalFixo)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2">
            Contas fixas, financiamentos e parcelados do mês
          </p>
        </div>

        {/* KPI 3: Variáveis do Mês */}
        <div className="glass-panel rounded-xl border border-blue-500/25 bg-blue-500/[0.03] p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
              Variáveis (Controlável)
            </span>
            <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10.5px] font-bold text-blue-300 tabular-nums">
              {metrics.totalMetaVariavel > 0
                ? `${Math.round((metrics.totalVariavel / metrics.totalMetaVariavel) * 100)}%`
                : "0%"}
            </span>
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-blue-300">
            {formatMoney(metrics.totalVariavel)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2">
            {monthTiming.isCurrentMonth
              ? `Dia ${monthTiming.currentDay}/${monthTiming.daysInMonth} (${monthTiming.pacingPct}% do mês)`
              : `Meta variável: ${formatMoney(metrics.totalMetaVariavel)}`}
          </p>
        </div>

        {/* KPI 4: Saldo Livre Variável + R$/dia */}
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) =>
              metrics.overCount > 0 ? (prev === "OVER" ? "ALL" : "OVER") : "ALL"
            )
          }
          className={cn(
            "text-left glass-panel rounded-xl border p-4 transition-all hover:border-border",
            metrics.restanteGeral < 0
              ? "border-red-500/30"
              : "border-emerald-500/25"
          )}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Saldo Livre Real
            </span>
            {monthTiming.daysRemaining > 0 && (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-bold tabular-nums",
                  metrics.restanteGeral > 0
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                    : "border-red-500/25 bg-red-500/10 text-red-400"
                )}
              >
                {metrics.restanteGeral > 0
                  ? `${formatMoney(metrics.dailyBudget)}/dia`
                  : `${metrics.overCount} estourada(s)`}
              </span>
            )}
          </div>
          <p
            className={cn(
              "text-2xl font-extrabold tabular-nums",
              metrics.restanteGeral < 0 ? "text-red-400" : "text-emerald-400"
            )}
          >
            {metrics.restanteGeral < 0 ? "-" : ""}
            {formatMoney(Math.abs(metrics.restanteGeral))}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2">
            {metrics.overCount > 0
              ? `${metrics.okCount} ok · ${metrics.warnCount} atenção · ${metrics.overCount} estour.`
              : monthTiming.daysRemaining > 0
              ? `Para os próximos ${monthTiming.daysRemaining} dias do mês`
              : "Período encerrado"}
          </p>
        </button>
      </div>

      {/* Barra de Ações Rápidas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Metas em 2 Camadas (Fixo Real + Variável Controlável)
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyPrevMonth}
            disabled={isCopyingPrev || salvarLoteMutation.isPending}
            className="h-9 border-border/60 bg-black/40 text-xs font-semibold gap-1.5"
          >
            <Copy className="h-3.5 w-3.5" />
            {isCopyingPrev ? "Copiando..." : "Copiar Mês Anterior"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setGerarDialogOpen(true)}
            className="h-9 border-border/60 bg-white/[0.04] hover:bg-white/10 text-xs font-semibold gap-1.5"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Planejador Especialista
          </Button>

          <Button
            size="sm"
            onClick={handleCreateNew}
            className="h-9 bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Nova Meta
          </Button>
        </div>
      </div>

      {/* Estado Vazio */}
      {orcamentos.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-border/40 py-14 px-4 text-center flex flex-col items-center">
          <Target className="h-11 w-11 text-muted-foreground/40 mb-3" />
          <h3 className="text-base font-bold text-foreground mb-1">
            Sem metas configuradas para este mês
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5">
            Abra o Planejador Especialista para separar automaticamente seus contratos fixos do mês da margem real disponível para gastos variáveis.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyPrevMonth}
              disabled={isCopyingPrev || salvarLoteMutation.isPending}
              className="border-border/60 bg-black/40 text-xs font-semibold gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar Mês Anterior
            </Button>
            <Button
              size="sm"
              onClick={() => setGerarDialogOpen(true)}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold gap-1.5"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Abrir Planejador Especialista
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Barra de Filtros + Ordenação */}
          <div className="glass-panel rounded-xl border border-border/50 p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[190px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar categoria..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 pl-9 pr-8 bg-black/40 border-border/50 text-sm"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { value: "ALL", label: "Todas" },
                  { value: "OVER", label: "Estouradas" },
                  { value: "WARN", label: "Em Atenção" },
                  { value: "OK", label: "Saudáveis" },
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

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="h-9 rounded-lg border border-border/50 bg-black/50 px-3 text-xs font-semibold text-foreground outline-none focus:border-border ml-auto"
            >
              <option value="RISK">Ordenar: Maior risco (%)</option>
              <option value="SPENT">Ordenar: Maior gasto</option>
              <option value="LIMIT">Ordenar: Maior limite</option>
              <option value="NAME">Ordenar: A–Z</option>
            </select>
          </div>

          {/* Grid de Cards 2 Camadas */}
          {filteredList.length === 0 ? (
            <div className="glass-panel rounded-xl border border-border/40 py-12 text-center text-sm text-muted-foreground">
              Nenhuma meta encontrada com os filtros atuais.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredList.map((orc) => {
                const gastoFixo = orc.gastoFixo || 0;
                const gastoVar =
                  orc.gastoVariavel ?? Math.max(0, orc.gasto - gastoFixo);
                const metaVar = Math.max(0, orc.limite - gastoFixo);
                const pctVar = metaVar > 0 ? (gastoVar / metaVar) * 100 : 0;

                const isOver = orc.percentual > 100;
                const isWarn = !isOver && orc.percentual >= 70;
                const pacingWarn =
                  monthTiming.isCurrentMonth &&
                  !isOver &&
                  metaVar > 0 &&
                  pctVar > monthTiming.pacingPct + 15;

                const pctFixoBar =
                  orc.limite > 0 ? Math.min(100, (gastoFixo / orc.limite) * 100) : 0;
                const pctVarBar =
                  orc.limite > 0
                    ? Math.min(100 - pctFixoBar, (gastoVar / orc.limite) * 100)
                    : 0;

                const dailyLeft =
                  orc.restante > 0 && monthTiming.daysRemaining > 0
                    ? orc.restante / monthTiming.daysRemaining
                    : 0;

                const fixosList = orc.itensFixos || [];
                const subsList = orc.subcategorias || [];
                const hasDetails = fixosList.length > 0 || subsList.length > 0;
                const isDetailsOpen = openDetails.has(orc.orcamentoId);
                const isEditingInline = inlineEditId === orc.orcamentoId;

                return (
                  <div
                    key={orc.orcamentoId}
                    className={cn(
                      "glass-panel rounded-2xl border p-4 sm:p-5 transition-colors",
                      isOver
                        ? "border-red-500/35 bg-red-500/[0.04]"
                        : isWarn
                        ? "border-amber-500/30"
                        : "border-border/55 hover:border-border"
                    )}
                  >
                    {/* Cabeçalho */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-10 rounded-md shrink-0"
                          style={{ backgroundColor: orc.categoriaCor || "#94a3b8" }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-extrabold text-foreground truncate">
                              {orc.categoriaNome}
                            </h3>
                            {isOver ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold text-red-400">
                                <Flame className="h-2.5 w-2.5" />
                                Estourou
                              </span>
                            ) : pacingWarn ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                <Zap className="h-2.5 w-2.5" />
                                Variável acelerado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                Sob controle
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                            {isOver ? (
                              <span className="text-red-400 font-semibold">
                                Ultrapassou {formatMoney(Math.abs(orc.restante))}
                              </span>
                            ) : (
                              <>
                                Livre:{" "}
                                <strong className="text-foreground">
                                  {formatMoney(orc.restante)}
                                </strong>
                                {dailyLeft > 0 && (
                                  <span className="text-emerald-400 font-semibold">
                                    {" "}
                                    · {formatMoney(dailyLeft)}/dia
                                  </span>
                                )}
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base sm:text-lg font-black tabular-nums text-foreground">
                          {formatMoney(orc.gasto)}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center justify-end gap-1 mt-0.5">
                          <span>de</span>
                          {isEditingInline ? (
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              autoFocus
                              value={inlineValue}
                              onChange={(e) => setInlineValue(e.target.value)}
                              onBlur={() => commitInlineEdit(orc)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitInlineEdit(orc);
                                if (e.key === "Escape") setInlineEditId(null);
                              }}
                              className="w-24 rounded-md border border-white/60 bg-black px-1.5 py-0.5 text-right text-xs font-bold text-foreground outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(orc)}
                              className="font-bold text-foreground/90 border-b border-dashed border-white/30 hover:border-white inline-flex items-center gap-1 tabular-nums"
                              title="Clique para editar o limite total rapidamente"
                            >
                              {formatMoney(orc.limite)}
                              <Pencil className="h-2.5 w-2.5 opacity-60" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 2 Camadas lado a lado */}
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="rounded-xl border border-purple-500/25 bg-purple-500/[0.06] px-3 py-2">
                        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                          <Lock className="h-2.5 w-2.5" />
                          Fixo / Parcelas
                        </span>
                        <strong className="block text-sm font-extrabold tabular-nums text-purple-300 mt-0.5">
                          {formatMoney(gastoFixo)}
                        </strong>
                        <span className="text-[10px] text-muted-foreground">
                          {fixosList.length}{" "}
                          {fixosList.length === 1 ? "contrato" : "contratos"} no mês
                        </span>
                      </div>

                      <div className="rounded-xl border border-blue-500/25 bg-blue-500/[0.06] px-3 py-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-300">
                          Variável (Controlável)
                        </span>
                        <strong className="block text-sm font-extrabold tabular-nums text-blue-300 mt-0.5">
                          {formatMoney(gastoVar)}{" "}
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            / {formatMoney(metaVar)}
                          </span>
                        </strong>
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          {metaVar > 0
                            ? `${pctVar.toFixed(0)}% da meta variável`
                            : "Sem margem variável"}
                        </span>
                      </div>
                    </div>

                    {/* Barra Segmentada: Roxo (Fixo Real) + Azul/Vermelho (Variável) */}
                    <div className="relative h-2.5 w-full rounded-full bg-white/[0.07] my-2.5 flex overflow-hidden gap-0.5">
                      {pctFixoBar > 0 && (
                        <div
                          className="h-full bg-purple-400 transition-all duration-500"
                          style={{ width: `${pctFixoBar}%` }}
                          title={`Fixo/Parcelas reais: ${formatMoney(gastoFixo)}`}
                        />
                      )}
                      {pctVarBar > 0 && (
                        <div
                          className={cn(
                            "h-full transition-all duration-500",
                            isOver ? "bg-red-500" : "bg-blue-400"
                          )}
                          style={{ width: `${pctVarBar}%` }}
                          title={`Variável gasto: ${formatMoney(gastoVar)}`}
                        />
                      )}
                    </div>

                    {/* Rodapé */}
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                      <span className="tabular-nums">
                        Uso total:{" "}
                        <strong
                          className={
                            isOver
                              ? "text-red-400"
                              : isWarn
                              ? "text-amber-300"
                              : "text-emerald-400"
                          }
                        >
                          {orc.percentual.toFixed(1)}%
                        </strong>
                      </span>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEditModal(orc)}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-white/10"
                          title="Editar meta"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(orc)}
                          className="h-7 w-7 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                          title="Excluir meta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Expansível: Contratos Fixos + Subcategorias */}
                    {hasDetails && (
                      <div className="mt-3 pt-3 border-t border-border/35">
                        <button
                          type="button"
                          onClick={() => toggleDetails(orc.orcamentoId)}
                          className="w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <span className="font-semibold">
                            Composição do mês (
                            {fixosList.length > 0 &&
                              `${fixosList.length} ${
                                fixosList.length === 1 ? "fixo" : "fixos"
                              }`}
                            {fixosList.length > 0 && subsList.length > 0 && " · "}
                            {subsList.length > 0 &&
                              `${subsList.length} ${
                                subsList.length === 1 ? "subcategoria" : "subcategorias"
                              }`}
                            )
                          </span>
                          <ChevronDown
                            className={cn(
                              "h-3.5 w-3.5 transition-transform",
                              isDetailsOpen && "rotate-180"
                            )}
                          />
                        </button>

                        {isDetailsOpen && (
                          <div className="mt-2.5 space-y-2">
                            {fixosList.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                                  Contratos Fixos & Parcelas do Mês (Exato)
                                </p>
                                {fixosList.map((f, idx) => (
                                  <div
                                    key={`${orc.orcamentoId}-f-${idx}`}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-purple-500/20 bg-purple-500/[0.04] px-2.5 py-1.5 text-xs"
                                  >
                                    <span className="truncate text-foreground/90 flex items-center gap-1.5">
                                      <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-300 shrink-0">
                                        {ORIGEM_LABEL[f.origem] || f.origem}
                                      </span>
                                      <span className="truncate">{f.nome}</span>
                                    </span>
                                    <strong className="tabular-nums text-purple-200 shrink-0">
                                      {formatMoney(f.valor)}
                                    </strong>
                                  </div>
                                ))}
                              </div>
                            )}

                            {subsList.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  Por Subcategoria
                                </p>
                                {[...subsList]
                                  .sort((a, b) => b.gasto - a.gasto)
                                  .map((sub) => {
                                    const subPct =
                                      orc.gasto > 0
                                        ? Math.round((sub.gasto / orc.gasto) * 100)
                                        : 0;
                                    return (
                                      <div
                                        key={sub.categoriaId}
                                        className="grid grid-cols-[1fr_76px_84px] items-center gap-2 text-xs"
                                      >
                                        <span className="truncate text-foreground/90">
                                          {sub.nome}
                                        </span>
                                        <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                                          <div
                                            className="h-full rounded-full"
                                            style={{
                                              width: `${subPct}%`,
                                              backgroundColor:
                                                sub.cor || "rgba(255,255,255,0.4)",
                                            }}
                                          />
                                        </div>
                                        <span className="text-right font-bold tabular-nums text-foreground">
                                          {formatMoney(sub.gasto)}
                                        </span>
                                      </div>
                                    );
                                  })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal Nova / Editar Meta */}
      {formOpen && (
        <OrcamentoFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          orcamento={editingOrcamento}
          mesContexto={mes}
          anoContexto={ano}
        />
      )}

      {/* Modal Planejador Especialista */}
      {gerarDialogOpen && (
        <GerarOrcamentoDialog
          open={gerarDialogOpen}
          onOpenChange={setGerarDialogOpen}
          mes={mes}
          ano={ano}
        />
      )}

      {/* Modal Confirmar Exclusão */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="glass-panel border-border/50 sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-foreground">Excluir Meta</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja remover o orçamento de{" "}
              <strong className="text-foreground">
                {deleteTarget?.categoriaNome}
              </strong>{" "}
              neste mês?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="border-border/50"
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={deletarMutation.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                deletarMutation.mutate(deleteTarget.orcamentoId, {
                  onSuccess: () => setDeleteTarget(null),
                });
              }}
            >
              {deletarMutation.isPending ? "Excluindo..." : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
