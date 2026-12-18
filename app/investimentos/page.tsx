"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Landmark,
  PiggyBank,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { AppLayout } from "@/components/layout/AppLayout";
import { CarteiraAtivosPanel } from "@/features/investimentos/components/CarteiraAtivosPanel";
import { ConsultorIaPanel } from "@/features/ia/components/ConsultorIaPanel";
import { usePrivacy } from "@/hooks/use-privacy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn, formatCurrency as rawFormatCurrency } from "@/lib/utils";
import {
  ApiResponse,
  Categoria,
  Conta,
  LancamentoResponse,
  TipoCategoria,
  TipoConta,
} from "@/types";

type MoveMode = "APORTE" | "RESGATE" | "RENDIMENTO";

export default function InvestimentosPage() {
  const queryClient = useQueryClient();
  const { privacyMode } = usePrivacy();

  const todayIso = new Date().toISOString().split("T")[0];
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveMode, setMoveMode] = useState<MoveMode>("APORTE");
  const [origemId, setOrigemId] = useState<string>("");
  const [destinoId, setDestinoId] = useState<string>("");
  const [valor, setValor] = useState<string>("");
  const [dataMov, setDataMov] = useState<string>(todayIso);
  const [descricao, setDescricao] = useState<string>("");

  const [newAccOpen, setNewAccOpen] = useState(false);
  const [accNome, setAccNome] = useState("");
  const [accSaldoInicial, setAccSaldoInicial] = useState("0");

  const formatMoney = (val: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(val);

  // Queries
  const { data: contas = [], isLoading: loadingContas } = useQuery<Conta[]>({
    queryKey: ["contas"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return data.data ?? [];
    },
  });

  const { data: categoriasReceita = [] } = useQuery<Categoria[]>({
    queryKey: ["categorias", "RECEITA"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Categoria[]>>("/categorias", {
        params: { tipo: TipoCategoria.RECEITA },
      });
      return data.data ?? [];
    },
  });

  const { data: transacoes = [], isLoading: loadingTx } = useQuery<
    LancamentoResponse[]
  >({
    queryKey: ["transacoes", "investimentos-view"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<any>>("/transacoes", {
        params: { page: 0, size: 120, ordem: "desc" },
      });
      const payload = data.data;
      return Array.isArray(payload) ? payload : payload?.content ?? [];
    },
  });

  // Separação real de contas: Investimentos vs Caixa Disponível
  const contasInvestimento = useMemo(
    () =>
      contas
        .filter((c) => c.ativa && c.tipo === TipoConta.INVESTIMENTO)
        .sort((a, b) => (Number(b.saldoAtual) || 0) - (Number(a.saldoAtual) || 0)),
    [contas]
  );

  const contasCaixa = useMemo(
    () =>
      contas.filter(
        (c) =>
          c.ativa &&
          c.tipo !== TipoConta.INVESTIMENTO &&
          c.tipo !== TipoConta.CARTAO_CREDITO
      ),
    [contas]
  );

  const invNamesSet = useMemo(
    () => new Set(contasInvestimento.map((c) => c.nome.toLowerCase())),
    [contasInvestimento]
  );

  const invIdsSet = useMemo(
    () => new Set(contasInvestimento.map((c) => c.id)),
    [contasInvestimento]
  );

  // Helper para ler legs quando presentes ou inferir pela string conta ("Origem -> Destino")
  const getTransferDirectionForInv = (t: any): "APORTE" | "RESGATE" | "REALOCACAO" | null => {
    if (t.tipo !== "TRANSFERENCIA") return null;
    const legs = Array.isArray(t.lancamentos) ? t.lancamentos : [];
    if (legs.length > 0) {
      const credInv = legs.some(
        (l: any) => l.direcao === "CREDITO" && invIdsSet.has(l.contaId)
      );
      const debInv = legs.some(
        (l: any) => l.direcao === "DEBITO" && invIdsSet.has(l.contaId)
      );
      if (credInv && !debInv) return "APORTE";
      if (debInv && !credInv) return "RESGATE";
      if (credInv && debInv) return "REALOCACAO";
      return null;
    }

    const contaStr = String(t.conta || "").toLowerCase();
    const parts = contaStr.split(/->|→/).map((s) => s.trim());
    if (parts.length === 2) {
      const origIsInv = invNamesSet.has(parts[0]);
      const destIsInv = invNamesSet.has(parts[1]);
      if (!origIsInv && destIsInv) return "APORTE";
      if (origIsInv && !destIsInv) return "RESGATE";
      if (origIsInv && destIsInv) return "REALOCACAO";
      return null;
    }

    if (invNamesSet.has(contaStr)) return "APORTE";
    return null;
  };

  // Movimentações ligadas às contas de investimento
  const movimentacoesInvestimento = useMemo(() => {
    return transacoes.filter((t: any) => {
      if (Array.isArray(t.lancamentos) && t.lancamentos.length > 0) {
        return t.lancamentos.some((l: any) => invIdsSet.has(l.contaId));
      }
      const contaStr = String(t.conta || "").toLowerCase();
      if (invNamesSet.has(contaStr)) return true;
      for (const invName of invNamesSet) {
        if (invName && contaStr.includes(invName)) return true;
      }
      return false;
    });
  }, [transacoes, invIdsSet, invNamesSet]);

  // KPIs
  const stats = useMemo(() => {
    const totalInvestido = contasInvestimento.reduce(
      (acc, c) => acc + (Number(c.saldoAtual) || 0),
      0
    );
    const totalCaixa = contasCaixa.reduce(
      (acc, c) => acc + (Number(c.saldoAtual) || 0),
      0
    );
    const patrimonioTotal = totalInvestido + totalCaixa;
    const pctInvestido =
      patrimonioTotal > 0 ? (totalInvestido / patrimonioTotal) * 100 : 0;

    let aportadoMes = 0;
    let rendimentosMes = 0;

    for (const t of movimentacoesInvestimento) {
      if (!t.dataReferencia) continue;
      const [y, m] = t.dataReferencia.split("-").map(Number);
      if (y !== currentYear || m !== currentMonth) continue;

      if (t.tipo === "TRANSFERENCIA") {
        const dir = getTransferDirectionForInv(t);
        if (dir === "APORTE") aportadoMes += Number(t.valor) || 0;
        if (dir === "RESGATE") aportadoMes -= Number(t.valor) || 0;
      } else if (t.tipo === "RECEITA") {
        rendimentosMes += Number(t.valor) || 0;
      }
    }

    return {
      totalInvestido,
      totalCaixa,
      patrimonioTotal,
      pctInvestido,
      aportadoMes,
      rendimentosMes,
    };
  }, [
    contasInvestimento,
    contasCaixa,
    movimentacoesInvestimento,
    invIdsSet,
    invNamesSet,
    currentMonth,
    currentYear,
  ]);

  // Mutations
  const criarContaInvMutation = useMutation({
    mutationFn: async () => {
      await api.post("/contas", {
        nome: accNome.trim(),
        tipo: TipoConta.INVESTIMENTO,
        saldoInicial: Number(accSaldoInicial.replace(",", ".")) || 0,
        cor: "#a855f7",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contas"] });
      toast.success("Conta de investimento criada!");
      setNewAccOpen(false);
      setAccNome("");
      setAccSaldoInicial("0");
    },
    onError: () => toast.error("Não foi possível criar a conta de investimento."),
  });

  const registrarMovMutation = useMutation({
    mutationFn: async () => {
      const valNum = Number(valor.replace(",", "."));
      if (!Number.isFinite(valNum) || valNum <= 0) {
        throw new Error("Informe um valor válido.");
      }

      if (moveMode === "RENDIMENTO") {
        const catInv = categoriasReceita.find((c) =>
          c.nome.toLowerCase().includes("invest")
        );
        await api.post("/transacoes", {
          descricao: descricao.trim() || "Rendimento / Dividendos",
          valor: valNum,
          data: dataMov,
          tipo: "RECEITA",
          categoriaId: catInv?.id ?? categoriasReceita[0]?.id ?? null,
          contaOrigemId: Number(origemId),
          status: "PAGO",
        });
      } else {
        if (!origemId || !destinoId || origemId === destinoId) {
          throw new Error("Selecione contas de origem e destino diferentes.");
        }
        await api.post("/transacoes", {
          descricao:
            descricao.trim() ||
            (moveMode === "APORTE"
              ? "Aporte em Investimentos"
              : "Resgate de Investimentos"),
          valor: valNum,
          data: dataMov,
          tipo: "TRANSFERENCIA",
          contaOrigemId: Number(origemId),
          contaDestinoId: Number(destinoId),
          status: "PAGO",
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contas"] });
      queryClient.invalidateQueries({ queryKey: ["transacoes"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-v2"] });
      toast.success(
        moveMode === "APORTE"
          ? "Aporte registrado (sem contabilizar como despesa)!"
          : moveMode === "RESGATE"
          ? "Resgate transferido para o seu caixa!"
          : "Rendimento registrado com sucesso!"
      );
      setMoveOpen(false);
      setValor("");
      setDescricao("");
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message || err?.message || "Erro ao registrar movimentação."
      );
    },
  });

  const openMoveModal = (mode: MoveMode, presetInvId?: number) => {
    setMoveMode(mode);
    setDataMov(todayIso);
    setValor("");
    setDescricao("");

    const defaultInv = String(presetInvId ?? contasInvestimento[0]?.id ?? "");
    const defaultCaixa = String(contasCaixa[0]?.id ?? "");

    if (mode === "APORTE") {
      setOrigemId(defaultCaixa);
      setDestinoId(defaultInv);
    } else if (mode === "RESGATE") {
      setOrigemId(defaultInv);
      setDestinoId(defaultCaixa);
    } else {
      setOrigemId(defaultInv);
      setDestinoId("");
    }
    setMoveOpen(true);
  };

  const formatDate = (iso: string) => {
    if (!iso) return "-";
    return format(new Date(iso + "T12:00:00Z"), "dd/MM/yyyy", { locale: ptBR });
  };

  const classifyMov = (t: LancamentoResponse) => {
    if (t.tipo === "RECEITA") {
      return {
        label: "Rendimento",
        badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
        sign: "+",
        color: "text-emerald-400",
      };
    }
    if (t.tipo === "TRANSFERENCIA") {
      const dir = getTransferDirectionForInv(t);
      if (dir === "APORTE") {
        return {
          label: "Aporte",
          badge: "border-purple-500/30 bg-purple-500/10 text-purple-300",
          sign: "+",
          color: "text-purple-300",
        };
      }
      if (dir === "RESGATE") {
        return {
          label: "Resgate",
          badge: "border-blue-500/30 bg-blue-500/10 text-blue-300",
          sign: "-",
          color: "text-blue-300",
        };
      }
      return {
        label: "Realocação",
        badge: "border-border/60 bg-white/5 text-muted-foreground",
        sign: "",
        color: "text-foreground",
      };
    }
    return {
      label: "Saída",
      badge: "border-red-500/30 bg-red-500/10 text-red-400",
      sign: "-",
      color: "text-red-400",
    };
  };

  return (
    <AppLayout>
      <div className="space-y-6 pb-10 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
              <TrendingUp className="h-7 w-7 text-purple-400" />
              Investimentos & Patrimônio
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Seu patrimônio investido separado do saldo de caixa do dia a dia — aportes via transferência não contabilizam como despesa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setNewAccOpen(true)}
              className="h-9 border-border/60 bg-black/40 text-xs font-semibold gap-1.5"
            >
              <Building2 className="h-3.5 w-3.5" />
              Nova Conta Investimento
            </Button>

            {contasInvestimento.length > 0 && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openMoveModal("RENDIMENTO")}
                  className="h-9 border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Rendimento
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openMoveModal("RESGATE")}
                  className="h-9 border-blue-500/30 bg-blue-500/10 text-blue-300 hover:bg-blue-500/20 text-xs font-semibold gap-1.5"
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  Resgatar
                </Button>
                <Button
                  size="sm"
                  onClick={() => openMoveModal("APORTE")}
                  className="h-9 bg-primary text-primary-foreground hover:bg-primary/90 font-bold gap-1.5"
                >
                  <ArrowUpRight className="h-4 w-4" />
                  Fazer Aporte
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Investimentos v2: Metas 74k/600k, Alocação, Posições por Ativo e Proventos */}
        <CarteiraAtivosPanel contasInvestimento={contasInvestimento} />

        {/* Consultor IA (Agregados de Patrimônio e Metas) */}
        <ConsultorIaPanel contexto="INVESTIMENTOS" />

        {/* 4 KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="glass-panel rounded-xl border border-purple-500/30 bg-purple-500/[0.04] p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                Patrimônio Investido
              </span>
              <span className="rounded-full border border-purple-500/30 bg-purple-500/15 px-2 py-0.5 text-[10.5px] font-bold text-purple-300">
                {contasInvestimento.length}{" "}
                {contasInvestimento.length === 1 ? "conta" : "contas"}
              </span>
            </div>
            <p className="text-2xl font-black tabular-nums text-foreground">
              {formatMoney(stats.totalInvestido)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-2">
              Fora do Saldo em Conta do Dashboard
            </p>
          </div>

          <div className="glass-panel rounded-xl border border-border/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Aportado no Mês
              </span>
              <span className="rounded-full border border-purple-500/25 bg-purple-500/10 px-2 py-0.5 text-[10.5px] font-bold text-purple-300">
                Líquido
              </span>
            </div>
            <p
              className={cn(
                "text-2xl font-extrabold tabular-nums",
                stats.aportadoMes >= 0 ? "text-purple-300" : "text-blue-300"
              )}
            >
              {stats.aportadoMes >= 0 ? "+" : ""}
              {formatMoney(stats.aportadoMes)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-2">
              Aportes − resgates do mês atual
            </p>
          </div>

          <div className="glass-panel rounded-xl border border-emerald-500/20 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Rendimentos no Mês
              </span>
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-bold text-emerald-400">
                Proventos
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-emerald-400">
              {formatMoney(stats.rendimentosMes)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-2">
              Dividendos, FIIs e juros recebidos
            </p>
          </div>

          <div className="glass-panel rounded-xl border border-border/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Patrimônio Total
              </span>
              <span className="rounded-full border border-border/60 bg-white/5 px-2 py-0.5 text-[10.5px] font-bold text-foreground tabular-nums">
                {stats.pctInvestido.toFixed(0)}% investido
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-foreground">
              {formatMoney(stats.patrimonioTotal)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-2 tabular-nums">
              Caixa: {formatMoney(stats.totalCaixa)} + Inv:{" "}
              {formatMoney(stats.totalInvestido)}
            </p>
          </div>
        </div>

        {/* Contas de Investimento */}
        {loadingContas ? (
          <div className="glass-panel rounded-2xl border border-border/40 py-16 text-center text-sm text-muted-foreground">
            Carregando contas de investimento...
          </div>
        ) : contasInvestimento.length === 0 ? (
          <div className="glass-panel rounded-2xl border border-purple-500/25 py-16 px-4 text-center flex flex-col items-center">
            <PiggyBank className="h-12 w-12 text-purple-400/60 mb-3" />
            <h2 className="text-lg font-bold text-foreground mb-1">
              Crie sua primeira conta de Investimentos
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mb-5">
              Cadastre sua corretora, caixinha de reserva ou conta de investimentos (ex: XP, NuInvest, Tesouro). A partir daí, você envia aportes via transferência sem contar como despesa e sem misturar com o saldo do Dashboard!
            </p>
            <Button
              onClick={() => setNewAccOpen(true)}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Criar Conta de Investimento
            </Button>
          </div>
        ) : (
          <>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Minhas Contas de Investimento ({contasInvestimento.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {contasInvestimento.map((c) => {
                  const saldo = Number(c.saldoAtual) || 0;
                  const share =
                    stats.totalInvestido > 0
                      ? Math.max(0, (saldo / stats.totalInvestido) * 100)
                      : 0;

                  return (
                    <div
                      key={c.id}
                      className="glass-panel rounded-2xl border border-purple-500/25 p-5 flex flex-col justify-between gap-4 hover:border-purple-400/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 rounded-xl border border-purple-500/30 bg-purple-500/10 flex items-center justify-center text-purple-300 shrink-0">
                            <Landmark className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-extrabold text-foreground truncate">
                              {c.nome}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              {share.toFixed(1)}% da carteira
                            </p>
                          </div>
                        </div>
                      </div>

                      <div>
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                          Saldo Investido
                        </p>
                        <p className="text-2xl font-black tabular-nums text-foreground mt-0.5">
                          {formatMoney(saldo)}
                        </p>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden mt-2.5">
                          <div
                            className="h-full rounded-full bg-purple-400 transition-all duration-500"
                            style={{ width: `${Math.min(100, share)}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-border/35">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openMoveModal("APORTE", c.id)}
                          className="h-8 text-[11px] font-bold border-purple-500/30 bg-purple-500/10 text-purple-200 hover:bg-purple-500/20"
                        >
                          + Aporte
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openMoveModal("RESGATE", c.id)}
                          className="h-8 text-[11px] font-semibold border-border/50 bg-white/[0.03]"
                        >
                          Resgatar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openMoveModal("RENDIMENTO", c.id)}
                          className="h-8 text-[11px] font-semibold border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                        >
                          + Rend.
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Histórico de Movimentações */}
            <div className="glass-panel rounded-2xl border border-border/50 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border/40 bg-white/[0.02] flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Histórico de Aportes, Resgates e Rendimentos
                </h2>
                <span className="text-xs text-muted-foreground">
                  {movimentacoesInvestimento.length} movimentações
                </span>
              </div>

              {loadingTx ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  Carregando histórico...
                </div>
              ) : movimentacoesInvestimento.length === 0 ? (
                <div className="py-12 px-4 text-center text-sm text-muted-foreground">
                  Nenhuma movimentação registrada nas suas contas de investimento ainda. Clique em{" "}
                  <strong className="text-foreground">Fazer Aporte</strong> para enviar sua primeira reserva!
                </div>
              ) : (
                <div className="divide-y divide-border/35">
                  {movimentacoesInvestimento.slice(0, 30).map((t) => {
                    const meta = classifyMov(t);
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                meta.badge
                              )}
                            >
                              {meta.label}
                            </span>
                            <span className="text-sm font-semibold text-foreground truncate">
                              {t.descricao}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {formatDate(t.dataReferencia)} · {t.conta}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "text-sm font-extrabold tabular-nums shrink-0",
                            meta.color
                          )}
                        >
                          {meta.sign}
                          {formatMoney(Number(t.valor) || 0)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Modal: Fazer Aporte / Resgate / Rendimento */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="glass-panel border-border/50 sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-foreground text-lg font-extrabold">
              {moveMode === "APORTE"
                ? "Fazer Aporte em Investimentos"
                : moveMode === "RESGATE"
                ? "Resgatar Investimento para o Caixa"
                : "Registrar Rendimento / Dividendo"}
            </DialogTitle>
            <DialogDescription>
              {moveMode === "APORTE"
                ? "Transfere do seu caixa disponível para sua conta de investimentos sem contabilizar como despesa."
                : moveMode === "RESGATE"
                ? "Traz o valor da sua conta de investimentos de volta para o saldo em conta disponível."
                : "Registra dividendos, juros ou rendimentos recebidos na sua conta de investimentos."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              registrarMovMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            {moveMode === "APORTE" && (
              <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2.5 text-xs text-purple-200">
                <strong>Transferência Patrimonial:</strong> sai do Saldo em Conta, entra no seu Patrimônio Investido e <strong>não entra como despesa</strong> nos relatórios ou orçamentos.
              </div>
            )}

            <div className="space-y-2">
              <Label>
                {moveMode === "RENDIMENTO" ? "Conta de Investimento" : "Conta de Origem"}
              </Label>
              <Select value={origemId} onValueChange={(v) => setOrigemId(v || "")}>
                <SelectTrigger className="bg-black/40 border-border/50">
                  <SelectValue placeholder="Selecione a conta" />
                </SelectTrigger>
                <SelectContent className="glass-panel border-border/40">
                  {(moveMode === "APORTE" ? contasCaixa : contasInvestimento).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.nome} ({formatMoney(Number(c.saldoAtual) || 0)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {moveMode !== "RENDIMENTO" && (
              <div className="space-y-2">
                <Label>Conta de Destino</Label>
                <Select value={destinoId} onValueChange={(v) => setDestinoId(v || "")}>
                  <SelectTrigger className="bg-black/40 border-border/50">
                    <SelectValue placeholder="Selecione o destino" />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/40">
                    {(moveMode === "APORTE" ? contasInvestimento : contasCaixa).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nome} ({formatMoney(Number(c.saldoAtual) || 0)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Valor (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0,00"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  className="bg-black/40 border-border/50 font-bold tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input
                  type="date"
                  required
                  value={dataMov}
                  onChange={(e) => setDataMov(e.target.value)}
                  className="bg-black/40 border-border/50"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Descrição (opcional)</Label>
              <Input
                placeholder={
                  moveMode === "APORTE"
                    ? "Ex: Aporte Tesouro Selic / CDB"
                    : moveMode === "RESGATE"
                    ? "Ex: Resgate reserva de emergência"
                    : "Ex: Dividendos FIIs / Rendimento CDB"
                }
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className="bg-black/40 border-border/50"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMoveOpen(false)}
                className="border-border/50"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={registrarMovMutation.isPending}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
              >
                {registrarMovMutation.isPending ? "Salvando..." : "Confirmar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Nova Conta de Investimento */}
      <Dialog open={newAccOpen} onOpenChange={setNewAccOpen}>
        <DialogContent className="glass-panel border-border/50 sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              Nova Conta de Investimento
            </DialogTitle>
            <DialogDescription>
              Contas do tipo Investimento ficam separadas do seu Saldo em Conta no Dashboard.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              criarContaInvMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            <div className="space-y-2">
              <Label>Nome da Conta / Corretora</Label>
              <Input
                required
                placeholder="Ex: XP Investimentos, Caixinha Reserva, Tesouro"
                value={accNome}
                onChange={(e) => setAccNome(e.target.value)}
                className="bg-black/40 border-border/50"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label>Saldo Inicial já investido (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={accSaldoInicial}
                onChange={(e) => setAccSaldoInicial(e.target.value)}
                className="bg-black/40 border-border/50 font-bold tabular-nums"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setNewAccOpen(false)}
                className="border-border/50"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={criarContaInvMutation.isPending}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
              >
                {criarContaInvMutation.isPending ? "Criando..." : "Criar Conta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
