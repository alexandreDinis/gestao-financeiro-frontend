"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Layers,
  List,
  PauseCircle,
  Plus,
  Repeat,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmarPagamentoVencimentoDialog } from "@/features/dashboard/components/ConfirmarPagamentoVencimentoDialog";
import { TransacaoFormDialog } from "@/app/lancamentos/components/transacao-form-dialog";
import { usePrivacy } from "@/hooks/use-privacy";
import {
  ApiResponse,
  Conta,
  OrigemVencimento,
  TipoConta,
  Vencimento,
} from "@/types";
import { cn } from "@/lib/utils";

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

type TabMode = "pagar" | "receber";
type StatusFilter = "TODOS" | "ATRASADO" | "SEMANA" | "NO_PRAZO";
type OriginFilter = "TODAS" | OrigemVencimento;
type ViewMode = "urgencia" | "cronologica";

export default function ContasVencimentoPage() {
  const queryClient = useQueryClient();
  const { privacyMode } = usePrivacy();

  const today = new Date();
  const [mes, setMes] = useState(today.getMonth() + 1);
  const [ano, setAno] = useState(today.getFullYear());

  const [activeTab, setActiveTab] = useState<TabMode>("pagar");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("TODOS");
  const [originFilter, setOriginFilter] = useState<OriginFilter>("TODAS");
  const [viewMode, setViewMode] = useState<ViewMode>("urgencia");
  const [searchTerm, setSearchTerm] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedVencimento, setSelectedVencimento] = useState<Vencimento | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isNewLaunchOpen, setIsNewLaunchOpen] = useState(false);

  const isCurrentMonth = mes === today.getMonth() + 1 && ano === today.getFullYear();

  const { data: vencimentos = [], isLoading } = useQuery<Vencimento[]>({
    queryKey: ["vencimentos-todos", mes, ano],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Vencimento[]>>(
        `/dashboard/vencimentos?mes=${mes}&ano=${ano}`
      );
      return data.data ?? [];
    },
  });

  const { data: contas = [] } = useQuery<Conta[]>({
    queryKey: ["contas"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return data.data ?? [];
    },
  });

  // Saldo disponível em contas líquidas (Corrente, Poupança, Carteira)
  const saldoDisponivel = useMemo(() => {
    return contas
      .filter(
        (c) =>
          c.ativa &&
          c.tipo !== TipoConta.CARTAO_CREDITO &&
          c.tipo !== TipoConta.INVESTIMENTO
      )
      .reduce((acc, c) => acc + (Number(c.saldoAtual) || 0), 0);
  }, [contas]);

  const formatCurrency = (value: number) => {
    if (privacyMode) return "R$ •••••";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "-";
    return format(new Date(dateStr + "T12:00:00Z"), "dd/MM/yyyy", { locale: ptBR });
  };

  // Listas base por tipo (sem filtros de busca/status/origem para KPIs consistentes)
  const allDespesas = useMemo(
    () => vencimentos.filter((v) => v.tipo === "DESPESA"),
    [vencimentos]
  );
  const allReceitas = useMemo(
    () => vencimentos.filter((v) => v.tipo === "RECEITA"),
    [vencimentos]
  );

  // KPIs
  const kpis = useMemo(() => {
    const atrasados = allDespesas.filter((v) => v.atrasado);
    const semana = allDespesas.filter((v) => !v.atrasado && (v.venceHoje || v.diasRestantes <= 7));

    const totalAtrasados = atrasados.reduce((acc, v) => acc + v.valor, 0);
    const totalSemana = semana.reduce((acc, v) => acc + v.valor, 0);
    const totalPagar = allDespesas.reduce((acc, v) => acc + v.valor, 0);

    const receitasPrevistas = allReceitas.filter((v) => !v.pausarPrevisao);
    const receitasPausadas = allReceitas.filter((v) => Boolean(v.pausarPrevisao));
    const totalReceberPrevisto = receitasPrevistas.reduce((acc, v) => acc + v.valor, 0);
    const totalReceberPausado = receitasPausadas.reduce((acc, v) => acc + v.valor, 0);

    const coberturaPct =
      totalPagar <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((saldoDisponivel / totalPagar) * 100)));
    const coberturaDelta = saldoDisponivel - totalPagar;

    return {
      atrasadosCount: atrasados.length,
      totalAtrasados,
      semanaCount: semana.length,
      totalSemana,
      totalPagar,
      receitasPrevistasCount: receitasPrevistas.length,
      totalReceberPrevisto,
      totalReceberPausado,
      coberturaPct,
      coberturaDelta,
    };
  }, [allDespesas, allReceitas, saldoDisponivel]);

  // Lista filtrada para a aba ativa
  const filteredList = useMemo(() => {
    const base = activeTab === "pagar" ? allDespesas : allReceitas;
    const q = searchTerm.trim().toLowerCase();

    return base
      .filter((v) => {
        if (
          q &&
          !v.descricao.toLowerCase().includes(q) &&
          !(v.conta || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        if (originFilter !== "TODAS" && v.origem !== originFilter) {
          return false;
        }
        if (statusFilter === "ATRASADO" && !v.atrasado) return false;
        if (statusFilter === "SEMANA" && (v.atrasado || (!v.venceHoje && v.diasRestantes > 7))) {
          return false;
        }
        if (statusFilter === "NO_PRAZO" && (v.atrasado || v.venceHoje || v.diasRestantes <= 7)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.diasRestantes - b.diasRestantes);
  }, [activeTab, allDespesas, allReceitas, searchTerm, originFilter, statusFilter]);

  // Agrupamento por urgência
  const urgencyGroups = useMemo(() => {
    const atrasados = filteredList.filter((v) => v.atrasado);
    const semana = filteredList.filter((v) => !v.atrasado && (v.venceHoje || v.diasRestantes <= 7));
    const restante = filteredList.filter((v) => !v.atrasado && !v.venceHoje && v.diasRestantes > 7);

    return [
      {
        key: "atrasados",
        title: "Atrasados",
        dotClass: "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.65)]",
        items: atrasados,
      },
      {
        key: "semana",
        title: "Vence Hoje & Próximos 7 dias",
        dotClass: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]",
        items: semana,
      },
      {
        key: "restante",
        title: "Restante do Mês",
        dotClass: "bg-zinc-400",
        items: restante,
      },
    ].filter((g) => g.items.length > 0);
  }, [filteredList]);

  // Simulação de caixa pelos selecionados
  const selectedItems = useMemo(() => {
    const base = activeTab === "pagar" ? allDespesas : allReceitas;
    const idSet = new Set(selectedIds);
    return base.filter((v) => idSet.has(v.idUnico));
  }, [activeTab, allDespesas, allReceitas, selectedIds]);

  const totalSelected = useMemo(
    () => selectedItems.reduce((acc, v) => acc + v.valor, 0),
    [selectedItems]
  );

  const saldoAposSelecao =
    activeTab === "pagar" ? saldoDisponivel - totalSelected : saldoDisponivel + totalSelected;

  const hasActiveFilters =
    searchTerm.trim() !== "" || statusFilter !== "TODOS" || originFilter !== "TODAS";

  const resetFilters = () => {
    setSearchTerm("");
    setStatusFilter("TODOS");
    setOriginFilter("TODAS");
  };

  const handleTabChange = (tab: TabMode) => {
    setActiveTab(tab);
    setSelectedIds([]);
  };

  const handleQuickFilter = (status: StatusFilter) => {
    setActiveTab("pagar");
    setSelectedIds([]);
    setStatusFilter((prev) => (prev === status && activeTab === "pagar" ? "TODOS" : status));
  };

  const prevMonth = () => {
    setSelectedIds([]);
    if (mes === 1) {
      setMes(12);
      setAno((y) => y - 1);
    } else {
      setMes((m) => m - 1);
    }
  };

  const nextMonth = () => {
    setSelectedIds([]);
    if (mes === 12) {
      setMes(1);
      setAno((y) => y + 1);
    } else {
      setMes((m) => m + 1);
    }
  };

  const goToCurrentMonth = () => {
    setSelectedIds([]);
    setMes(today.getMonth() + 1);
    setAno(today.getFullYear());
  };

  const toggleSelect = (idUnico: string) => {
    setSelectedIds((prev) =>
      prev.includes(idUnico) ? prev.filter((id) => id !== idUnico) : [...prev, idUnico]
    );
  };

  const selectAllVisible = () => {
    const visibleIds = filteredList.map((v) => v.idUnico);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const toggleGroupCollapse = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenConfirm = (v: Vencimento) => {
    setSelectedVencimento(v);
    setIsConfirmOpen(true);
  };

  const renderOriginBadge = (origem: OrigemVencimento) => {
    switch (origem) {
      case OrigemVencimento.FATURA:
        return (
          <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/25 bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-300 whitespace-nowrap">
            <CreditCard className="h-3 w-3" />
            Fatura
          </span>
        );
      case OrigemVencimento.RECORRENCIA:
        return (
          <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-300 whitespace-nowrap">
            <Repeat className="h-3 w-3" />
            Recorrência
          </span>
        );
      case OrigemVencimento.PARCELA:
        return (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap">
            <FileText className="h-3 w-3" />
            Dívida
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
            Avulso
          </span>
        );
    }
  };

  const renderDueBadge = (v: Vencimento) => {
    if (v.atrasado) {
      return (
        <span className="inline-flex w-fit items-center rounded bg-red-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-red-400">
          há {Math.abs(v.diasRestantes)}d
        </span>
      );
    }
    if (v.venceHoje) {
      return (
        <span className="inline-flex w-fit items-center rounded bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-300">
          Vence hoje
        </span>
      );
    }
    if (v.diasRestantes <= 7) {
      return (
        <span className="inline-flex w-fit items-center rounded bg-amber-500/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-300/90">
          em {v.diasRestantes}d
        </span>
      );
    }
    return (
      <span className="inline-flex w-fit items-center rounded bg-white/5 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
        em {v.diasRestantes}d
      </span>
    );
  };

  const renderRow = (v: Vencimento) => {
    const isSelected = selectedIds.includes(v.idUnico);
    const isUrgent = v.atrasado;
    const isSoon = !v.atrasado && (v.venceHoje || v.diasRestantes <= 7);
    const isEstimado = v.valorPrevisto !== undefined && v.valorPrevisto !== null;

    return (
      <div
        key={v.idUnico}
        className={cn(
          "relative grid grid-cols-[28px_1fr_auto] md:grid-cols-[32px_118px_1fr_130px_135px_112px] items-center gap-3 px-3.5 py-3 border-b border-border/35 last:border-b-0 transition-colors",
          "hover:bg-white/[0.03]",
          isSelected && "bg-white/[0.055]",
          v.pausarPrevisao && "opacity-75"
        )}
      >
        {/* Indicador lateral de urgência */}
        <span
          className={cn(
            "absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full",
            isUrgent ? "bg-red-400" : isSoon ? "bg-amber-400" : "bg-transparent"
          )}
        />

        {/* Checkbox */}
        <div className="flex items-center justify-center">
          <Checkbox
            checked={isSelected}
            onCheckedChange={() => toggleSelect(v.idUnico)}
            aria-label={`Selecionar ${v.descricao}`}
          />
        </div>

        {/* Data + Prazo (Desktop) */}
        <div className="hidden md:flex flex-col gap-1">
          <span className="text-xs font-bold tabular-nums text-foreground">
            {formatDate(v.dataVencimento)}
          </span>
          {renderDueBadge(v)}
        </div>

        {/* Descrição + Conta + Badges */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-foreground truncate">
              {v.descricao}
            </span>
            {v.pausarPrevisao && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                <PauseCircle className="h-3 w-3" />
                Fora da Previsão
              </span>
            )}
            {isEstimado && (
              <span className="inline-flex items-center rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                Estimado
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {v.conta || "Sem conta vinculada"}
          </p>

          {/* Meta mobile */}
          <div className="flex md:hidden flex-wrap items-center gap-1.5 mt-1.5">
            <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
              {formatDate(v.dataVencimento)}
            </span>
            {renderDueBadge(v)}
            {renderOriginBadge(v.origem)}
          </div>
        </div>

        {/* Origem (Desktop) */}
        <div className="hidden md:flex items-center">{renderOriginBadge(v.origem)}</div>

        {/* Valor + Ação (empilhados no mobile, colunas no desktop) */}
        <div className="flex flex-col md:contents items-end gap-1.5">
          <div
            className={cn(
              "text-right text-sm font-extrabold tabular-nums",
              v.tipo === "DESPESA" ? "text-red-300" : "text-emerald-400"
            )}
          >
            {formatCurrency(v.valor)}
          </div>

          <div className="md:w-full">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleOpenConfirm(v)}
              className={cn(
                "h-8 w-full px-3 text-xs font-bold transition-all",
                v.tipo === "RECEITA"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950 hover:border-emerald-500"
                  : "border-border/70 bg-white/[0.04] text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary"
              )}
            >
              {v.tipo === "DESPESA" ? "Pagar" : "Receber"}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="flex flex-col gap-5 pb-28">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
              <Calendar className="h-7 w-7 text-foreground/80" />
              Contas a Pagar & Receber
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Central de compromissos, faturas, recorrências e cobertura de caixa do mês.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Navegador de Mês */}
            <div className="inline-flex items-center gap-1 rounded-xl border border-border/50 bg-black/40 p-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={prevMonth}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                title="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[132px] text-center text-sm font-bold text-foreground">
                {MONTHS[mes - 1]} {ano}
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={nextMonth}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                title="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {!isCurrentMonth && (
              <Button
                variant="outline"
                size="sm"
                onClick={goToCurrentMonth}
                className="h-10 border-border/50 bg-black/40 text-xs font-semibold"
              >
                Hoje
              </Button>
            )}

            <Button
              size="sm"
              onClick={() => setIsNewLaunchOpen(true)}
              className="h-10 bg-primary text-primary-foreground hover:bg-primary/90 font-bold gap-1.5 px-3.5"
            >
              <Plus className="h-4 w-4" />
              Novo Lançamento
            </Button>
          </div>
        </div>

        {/* Faixa de KPIs Acionáveis */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* KPI 1: Atrasados */}
          <button
            type="button"
            onClick={() => handleQuickFilter("ATRASADO")}
            className={cn(
              "text-left glass-panel rounded-xl p-4 border transition-all hover:border-red-500/40",
              statusFilter === "ATRASADO" && activeTab === "pagar"
                ? "border-red-500/50 bg-red-500/[0.06]"
                : "border-red-500/20"
            )}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                Atrasados
              </span>
              <span className="rounded-full border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[10.5px] font-bold text-red-400">
                {kpis.atrasadosCount} {kpis.atrasadosCount === 1 ? "item" : "itens"}
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-red-400">
              {formatCurrency(kpis.totalAtrasados)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center justify-between">
              <span>Clique para filtrar vencidos</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
            </p>
          </button>

          {/* KPI 2: Hoje & Próx. 7 dias */}
          <button
            type="button"
            onClick={() => handleQuickFilter("SEMANA")}
            className={cn(
              "text-left glass-panel rounded-xl p-4 border transition-all hover:border-amber-500/40",
              statusFilter === "SEMANA" && activeTab === "pagar"
                ? "border-amber-500/50 bg-amber-500/[0.06]"
                : "border-amber-500/20"
            )}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                Hoje & Próx. 7 dias
              </span>
              <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-bold text-amber-300">
                {kpis.semanaCount} {kpis.semanaCount === 1 ? "item" : "itens"}
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-amber-300">
              {formatCurrency(kpis.totalSemana)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center justify-between">
              <span>Prioridade imediata</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
            </p>
          </button>

          {/* KPI 3: Total a Pagar + Cobertura de Caixa */}
          <button
            type="button"
            onClick={() => handleQuickFilter("TODOS")}
            className="text-left glass-panel rounded-xl p-4 border border-border/50 transition-all hover:border-border"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5 text-foreground/75" />
                Total a Pagar
              </span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                  kpis.coberturaDelta >= 0
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                    : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                )}
              >
                {kpis.coberturaDelta >= 0 ? "100% Coberto" : `${kpis.coberturaPct}% Coberto`}
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-red-300">
              {formatCurrency(kpis.totalPagar)}
            </p>
            <div className="mt-2 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    kpis.coberturaDelta >= 0 ? "bg-emerald-400" : "bg-amber-400"
                  )}
                  style={{ width: `${kpis.coberturaPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-2">
                <span className="truncate">
                  Saldo: <strong className="text-foreground">{formatCurrency(saldoDisponivel)}</strong>
                </span>
                <span
                  className={cn(
                    "font-bold tabular-nums whitespace-nowrap",
                    kpis.coberturaDelta >= 0 ? "text-emerald-400" : "text-amber-300"
                  )}
                >
                  {kpis.coberturaDelta >= 0
                    ? `Sobra ${formatCurrency(kpis.coberturaDelta)}`
                    : `Faltam ${formatCurrency(Math.abs(kpis.coberturaDelta))}`}
                </span>
              </div>
            </div>
          </button>

          {/* KPI 4: A Receber (Previsto vs. Pausado) */}
          <button
            type="button"
            onClick={() => handleTabChange("receber")}
            className={cn(
              "text-left glass-panel rounded-xl p-4 border transition-all hover:border-emerald-500/40",
              activeTab === "receber"
                ? "border-emerald-500/50 bg-emerald-500/[0.05]"
                : "border-emerald-500/20"
            )}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                A Receber (Previsto)
              </span>
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-bold text-emerald-400">
                {kpis.receitasPrevistasCount}{" "}
                {kpis.receitasPrevistasCount === 1 ? "previsto" : "previstos"}
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-emerald-400">
              {formatCurrency(kpis.totalReceberPrevisto)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center justify-between gap-1">
              <span className="truncate">
                {kpis.totalReceberPausado > 0
                  ? `+ ${formatCurrency(kpis.totalReceberPausado)} fora da previsão`
                  : "Tudo incluído na previsão"}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </p>
          </button>
        </div>

        {/* Abas + Toggle de Visualização */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border/50 bg-black/40 p-1 w-fit">
            <button
              type="button"
              onClick={() => handleTabChange("pagar")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-all",
                activeTab === "pagar"
                  ? "bg-white/10 text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowDownRight className="h-4 w-4 text-red-400" />
              Contas a Pagar
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
                {allDespesas.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("receber")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-all",
                activeTab === "receber"
                  ? "bg-white/10 text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowUpRight className="h-4 w-4 text-emerald-400" />
              Contas a Receber
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
                {allReceitas.length}
              </span>
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg border border-border/50 bg-black/40 p-1 w-fit">
            <button
              type="button"
              onClick={() => setViewMode("urgencia")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all",
                viewMode === "urgencia"
                  ? "bg-white/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              Por Urgência
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cronologica")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all",
                viewMode === "cronologica"
                  ? "bg-white/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="h-3.5 w-3.5" />
              Cronológica
            </button>
          </div>
        </div>

        {/* Barra de Filtros Compacta */}
        <div className="glass-panel rounded-xl border border-border/50 p-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por descrição, conta ou cartão..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 pl-9 bg-black/40 border-border/50 text-sm"
            />
          </div>

          <div className="hidden lg:block h-5 w-px bg-border/50" />

          {/* Status chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "TODOS", label: "Todos" },
                { value: "ATRASADO", label: "Atrasados" },
                { value: "SEMANA", label: "Hoje / 7d" },
                { value: "NO_PRAZO", label: "No prazo" },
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

          {/* Origem chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "TODAS", label: "Todas origens" },
                { value: OrigemVencimento.FATURA, label: "Faturas" },
                { value: OrigemVencimento.RECORRENCIA, label: "Recorrências" },
                { value: OrigemVencimento.PARCELA, label: "Dívidas" },
                { value: OrigemVencimento.TRANSACAO, label: "Avulsos" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => setOriginFilter(chip.value)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                  originFilter === chip.value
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
        {isLoading ? (
          <div className="glass-panel rounded-xl border border-border/40 py-20 text-center text-sm text-muted-foreground">
            Carregando compromissos de {MONTHS[mes - 1]} {ano}...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="glass-panel rounded-xl border border-border/40 py-16 px-4 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-400/70 mx-auto mb-3" />
            <p className="text-sm font-semibold text-foreground">
              {hasActiveFilters
                ? "Nenhum compromisso encontrado com os filtros atuais."
                : activeTab === "pagar"
                ? `Nenhuma conta a pagar pendente em ${MONTHS[mes - 1]} ${ano}.`
                : `Nenhuma conta a receber pendente em ${MONTHS[mes - 1]} ${ano}.`}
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
        ) : viewMode === "cronologica" ? (
          <div className="glass-panel rounded-xl border border-border/50 overflow-hidden">
            {/* Header da tabela desktop */}
            <div className="hidden md:grid grid-cols-[32px_118px_1fr_130px_135px_112px] items-center gap-3 px-3.5 py-2.5 bg-white/[0.03] border-b border-border/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <div className="flex justify-center">
                <Checkbox
                  checked={
                    filteredList.length > 0 &&
                    filteredList.every((v) => selectedIds.includes(v.idUnico))
                  }
                  onCheckedChange={selectAllVisible}
                  aria-label="Selecionar todos"
                />
              </div>
              <span>Vencimento</span>
              <span>Descrição / Conta</span>
              <span>Origem</span>
              <span className="text-right">Valor</span>
              <span className="text-right">Ação</span>
            </div>
            {filteredList.map(renderRow)}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {urgencyGroups.map((group) => {
              const groupSum = group.items.reduce((acc, v) => acc + v.valor, 0);
              const isCollapsed = Boolean(collapsedGroups[group.key]);

              return (
                <div
                  key={group.key}
                  className="glass-panel rounded-xl border border-border/50 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group.key)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-2.5 bg-white/[0.03] border-b border-border/40 hover:bg-white/[0.05] transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={cn("h-2 w-2 rounded-full", group.dotClass)} />
                      <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                        {group.title}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-muted-foreground tabular-nums">
                        {group.items.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-extrabold tabular-nums text-muted-foreground">
                        {formatCurrency(groupSum)}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 text-muted-foreground transition-transform",
                          isCollapsed && "-rotate-90"
                        )}
                      />
                    </div>
                  </button>

                  {!isCollapsed && <div>{group.items.map(renderRow)}</div>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Barra Flutuante de Simulação de Caixa */}
      {selectedItems.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(880px,calc(100%-24px))] rounded-2xl border border-white/15 bg-zinc-950/95 backdrop-blur-xl px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.75)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Selecionados
              </span>
              <strong className="text-sm font-extrabold text-foreground">
                {selectedItems.length} {selectedItems.length === 1 ? "item" : "itens"}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {activeTab === "pagar"
                  ? "Total a pagar selecionado"
                  : "Total a receber selecionado"}
              </span>
              <strong
                className={cn(
                  "text-sm font-extrabold tabular-nums",
                  activeTab === "pagar" ? "text-red-300" : "text-emerald-400"
                )}
              >
                {formatCurrency(totalSelected)}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {activeTab === "pagar"
                  ? "Saldo em contas após pagar"
                  : "Saldo em contas após receber"}
              </span>
              <strong
                className={cn(
                  "text-sm font-extrabold tabular-nums",
                  saldoAposSelecao >= 0 ? "text-emerald-400" : "text-red-400"
                )}
              >
                {formatCurrency(saldoAposSelecao)}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={selectAllVisible}
              className="h-8 text-xs border-border/60 bg-white/5"
            >
              {filteredList.length > 0 &&
              filteredList.every((v) => selectedIds.includes(v.idUnico))
                ? "Desmarcar todos"
                : "Selecionar visíveis"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
              className="h-8 text-xs text-muted-foreground hover:text-foreground"
            >
              Limpar
            </Button>
          </div>
        </div>
      )}

      {/* Dialog de Confirmação de Pagamento/Recebimento */}
      <ConfirmarPagamentoVencimentoDialog
        open={isConfirmOpen}
        onOpenChange={(isOpen) => {
          setIsConfirmOpen(isOpen);
          if (!isOpen) {
            queryClient.invalidateQueries({ queryKey: ["vencimentos-todos"] });
            queryClient.invalidateQueries({ queryKey: ["contas"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          }
        }}
        vencimento={selectedVencimento}
      />

      {/* Dialog de Novo Lançamento v3 */}
      <TransacaoFormDialog
        open={isNewLaunchOpen}
        onOpenChange={(isOpen) => {
          setIsNewLaunchOpen(isOpen);
          if (!isOpen) {
            queryClient.invalidateQueries({ queryKey: ["vencimentos-todos"] });
            queryClient.invalidateQueries({ queryKey: ["contas"] });
          }
        }}
      />
    </AppLayout>
  );
}
