"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Lock,
  Scale,
  Sparkles,
  Unlock,
  Wand2,
} from "lucide-react";
import { useOrcamentosSugestaoQuery } from "../hooks/use-orcamentos-query";
import { useSalvarLoteOrcamentosMutation } from "../hooks/use-orcamentos-mutation";
import { ItemCompromissoOrcamento } from "../types";
import { useRelatorioReceitas } from "@/hooks/use-relatorio-receitas";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn, formatCurrency } from "@/lib/utils";

interface GerarOrcamentoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mes: number;
  ano: number;
}

type GenerationMode = "especialistas" | "historico";

interface CategoriaPlanejamento {
  categoriaId: number;
  categoriaNome: string;
  categoriaCor: string;
  pisoFixoMes: number;
  mediaVariavelHistorica: number;
  metaVariavel: number;
  pilar: string;
  pesoVariavel: number;
  locked: boolean;
  itensFixos: ItemCompromissoOrcamento[];
  itensVariaveis: ItemCompromissoOrcamento[];
}

const ORIGEM_LABEL: Record<string, string> = {
  FIXA: "Fixa",
  DIVIDA: "Dívida",
  PARCELADO: "Parcelado",
};

function normalizeText(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function getSpecialistVariableWeight(nome: string): { pilar: string; peso: number } {
  const n = normalizeText(nome);
  if (n.includes("alimenta") || n.includes("mercado") || n.includes("supermercado")) {
    return { pilar: "Essencial", peso: 30 };
  }
  if (n.includes("transporte") || n.includes("carro") || n.includes("combustivel")) {
    return { pilar: "Essencial", peso: 18 };
  }
  if (n.includes("moradia") || n.includes("casa") || n.includes("contas fixas")) {
    return { pilar: "Essencial", peso: 12 };
  }
  if (n.includes("saude") || n.includes("farmacia")) {
    return { pilar: "Essencial", peso: 12 };
  }
  if (n.includes("educa") || n.includes("curso")) {
    return { pilar: "Desenvolvimento", peso: 8 };
  }
  if (n.includes("lazer") || n.includes("restaurante") || n.includes("compra") || n.includes("pessoal")) {
    return { pilar: "Estilo de Vida", peso: 15 };
  }
  return { pilar: "Geral", peso: 8 };
}

export function GerarOrcamentoDialog({
  open,
  onOpenChange,
  mes,
  ano,
}: GerarOrcamentoDialogProps) {
  const [mode, setMode] = useState<GenerationMode>("especialistas");
  const [mesesHistorico, setMesesHistorico] = useState<number>(3);

  const [metaPoupancaPct, setMetaPoupancaPct] = useState<number>(20);
  const [autoRebalance, setAutoRebalance] = useState<boolean>(true);
  const [rendaManual, setRendaManual] = useState<number | null>(null);

  const [itens, setItens] = useState<CategoriaPlanejamento[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const { data: sugestoes, isLoading } = useOrcamentosSugestaoQuery(
    mes,
    ano,
    mesesHistorico,
    open
  );
  const receitasQuery = useRelatorioReceitas(ano, mes);
  const salvarLoteMutation = useSalvarLoteOrcamentosMutation(mes, ano);

  const mediaEntradasApi = receitasQuery.data?.mediaMensal ?? 0;
  const baseEntradas =
    rendaManual !== null
      ? rendaManual
      : mediaEntradasApi > 0
      ? mediaEntradasApi
      : receitasQuery.data?.totalMes ?? 0;

  const totalFixosDoMes = useMemo(
    () => itens.reduce((acc, i) => acc + i.pisoFixoMes, 0),
    [itens]
  );

  const tetoGastosPct = Math.max(10, 100 - metaPoupancaPct);
  const tetoTotalGastos = (baseEntradas * tetoGastosPct) / 100;
  const margemLivreVariavel = Math.max(0, tetoTotalGastos - totalFixosDoMes);

  // Distribui APENAS a margem livre variável entre as categorias
  // Prioriza o peso real do histórico variável (quando existe) combinado com o peso de especialista
  const distributeVariableMargin = (
    source: CategoriaPlanejamento[],
    targetVarMargin: number
  ): CategoriaPlanejamento[] => {
    if (targetVarMargin <= 0) {
      return source.map((i) => ({ ...i, metaVariavel: 0 }));
    }

    const totalHistVar = source.reduce((acc, i) => acc + i.mediaVariavelHistorica, 0);
    const totalPesoSpec = source.reduce((acc, i) => acc + i.pesoVariavel, 0) || 1;

    return source.map((item) => {
      const share =
        totalHistVar > 0
          ? item.mediaVariavelHistorica / totalHistVar
          : item.pesoVariavel / totalPesoSpec;
      return {
        ...item,
        metaVariavel: Number(Math.max(0, targetVarMargin * share).toFixed(2)),
      };
    });
  };

  useEffect(() => {
    if (!sugestoes) return;
    const baseItems: CategoriaPlanejamento[] = sugestoes.map((s) => {
      const rule = getSpecialistVariableWeight(s.categoriaNome);
      const pisoFixo = Number((s.pisoFixoMes || 0).toFixed(2));
      const mediaVar = Number((s.mediaVariavelHistorica || 0).toFixed(2));
      const metaVarInicial =
        s.limiteAtual !== null && s.limiteAtual !== undefined
          ? Math.max(0, Number((s.limiteAtual - pisoFixo).toFixed(2)))
          : mediaVar;

      return {
        categoriaId: s.categoriaId,
        categoriaNome: s.categoriaNome,
        categoriaCor: s.categoriaCor,
        pisoFixoMes: pisoFixo,
        mediaVariavelHistorica: mediaVar,
        metaVariavel: metaVarInicial,
        pilar: rule.pilar,
        pesoVariavel: rule.peso,
        locked: false,
        itensFixos: s.itensFixos || [],
        itensVariaveis: s.itensVariaveis || [],
      };
    });

    const fixoSum = baseItems.reduce((acc, i) => acc + i.pisoFixoMes, 0);
    const margem = Math.max(0, tetoTotalGastos - fixoSum);

    if (mode === "especialistas" && baseEntradas > 0) {
      setItens(distributeVariableMargin(baseItems, margem));
    } else {
      setItens(baseItems);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugestoes]);

  const handleSwitchMode = (nextMode: GenerationMode) => {
    setMode(nextMode);
    if (nextMode === "especialistas" && baseEntradas > 0) {
      setItens((prev) => distributeVariableMargin(prev, margemLivreVariavel));
    } else {
      setItens((prev) =>
        prev.map((i) => ({ ...i, metaVariavel: i.mediaVariavelHistorica }))
      );
    }
  };

  const handleChangePoupanca = (pct: number) => {
    setMetaPoupancaPct(pct);
    const nextTeto = (baseEntradas * (100 - pct)) / 100;
    const nextMargem = Math.max(0, nextTeto - totalFixosDoMes);
    if (mode === "especialistas" && baseEntradas > 0) {
      setItens((prev) => distributeVariableMargin(prev, nextMargem));
    }
  };

  // Edita SOMENTE a Meta Variável da categoria; o Piso Fixo nunca é tocado!
  const handleMetaVariavelChange = (catId: number, novoVarRaw: number) => {
    const novoVar = Math.max(0, Number.isFinite(novoVarRaw) ? novoVarRaw : 0);

    setItens((prev) => {
      const target = prev.find((i) => i.categoriaId === catId);
      if (!target) return prev;

      const delta = novoVar - target.metaVariavel;

      if (mode !== "especialistas" || !autoRebalance || margemLivreVariavel <= 0) {
        return prev.map((i) =>
          i.categoriaId === catId
            ? { ...i, metaVariavel: Number(novoVar.toFixed(2)) }
            : i
        );
      }

      const unlockedOthers = prev.filter(
        (i) => i.categoriaId !== catId && !i.locked
      );
      const sumUnlocked = unlockedOthers.reduce(
        (acc, i) => acc + i.metaVariavel,
        0
      );

      return prev.map((item) => {
        if (item.categoriaId === catId) {
          const capped = Math.min(novoVar, margemLivreVariavel);
          return { ...item, metaVariavel: Number(capped.toFixed(2)) };
        }
        if (item.locked || unlockedOthers.length === 0) return item;

        let nextVar = item.metaVariavel;
        if (sumUnlocked > 0) {
          const prop = item.metaVariavel / sumUnlocked;
          nextVar = Math.max(0, item.metaVariavel - delta * prop);
        } else if (delta < 0) {
          nextVar = Math.max(0, -delta / unlockedOthers.length);
        }
        return { ...item, metaVariavel: Number(nextVar.toFixed(2)) };
      });
    });
  };

  const toggleLock = (catId: number) => {
    setItens((prev) =>
      prev.map((i) => (i.categoriaId === catId ? { ...i, locked: !i.locked } : i))
    );
  };

  const toggleExpand = (catId: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const totalMetaVariavel = useMemo(
    () => itens.reduce((acc, i) => acc + i.metaVariavel, 0),
    [itens]
  );
  const totalOrcadoFinal = totalFixosDoMes + totalMetaVariavel;
  const pctSobreEntradas =
    baseEntradas > 0 ? (totalOrcadoFinal / baseEntradas) * 100 : 0;

  const handleConfirmar = () => {
    const validos = itens.filter((i) => i.pisoFixoMes + i.metaVariavel > 0);
    if (validos.length === 0) return;

    salvarLoteMutation.mutate(
      {
        mes,
        ano,
        orcamentos: validos.map((i) => ({
          categoriaId: i.categoriaId,
          limite: Number((i.pisoFixoMes + i.metaVariavel).toFixed(2)),
        })),
      },
      {
        onSuccess: () => onOpenChange(false),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] sm:max-w-[1140px] max-h-[92vh] h-[90vh] flex flex-col glass-panel border-border/50 bg-zinc-950/95 text-foreground p-0 gap-0 overflow-hidden">
        {/* Header */}
        <DialogHeader className="p-5 pb-4 border-b border-border/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-foreground">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg sm:text-xl font-extrabold text-foreground">
                Planejador Especialista (2 Camadas)
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                Separação real: <strong>Fixos & Parcelas do mês</strong> ficam no valor exato; você ajusta e rebalanceia <strong>apenas as Metas Variáveis</strong>.
              </DialogDescription>
            </div>
          </div>

          <div className="mt-3.5 inline-flex rounded-xl border border-border/50 bg-black/50 p-1 w-fit">
            <button
              type="button"
              onClick={() => handleSwitchMode("especialistas")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all",
                mode === "especialistas"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Especialistas (50/30/20)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("historico")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all",
                mode === "historico"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Wand2 className="h-3.5 w-3.5" />
              Histórico Variável Real
            </button>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Cascata do Especialista */}
          {mode === "especialistas" ? (
            <div className="rounded-xl border border-border/50 bg-black/40 p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                    1. Base: Média de Entradas
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step="100"
                    value={baseEntradas > 0 ? Number(baseEntradas.toFixed(2)) : ""}
                    placeholder="Ex: 11000"
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setRendaManual(val);
                      const nextMargem = Math.max(
                        0,
                        (val * (100 - metaPoupancaPct)) / 100 - totalFixosDoMes
                      );
                      setItens((prev) => distributeVariableMargin(prev, nextMargem));
                    }}
                    className="h-9 bg-black/60 border-border/50 font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                    2. Meta Reserva / Poupança
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[10, 20, 30].map((pct) => (
                      <Button
                        key={pct}
                        type="button"
                        size="sm"
                        variant={metaPoupancaPct === pct ? "default" : "outline"}
                        onClick={() => handleChangePoupanca(pct)}
                        className={cn(
                          "flex-1 h-9 text-xs",
                          metaPoupancaPct === pct
                            ? "bg-primary text-primary-foreground font-bold"
                            : "bg-black/40 border-border/40 text-muted-foreground"
                        )}
                      >
                        {pct}%
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-black/50 px-3 h-9">
                  <span className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                    <Scale className="h-3.5 w-3.5 text-blue-400" />
                    Rebalancear variáveis
                  </span>
                  <Switch
                    checked={autoRebalance}
                    onCheckedChange={setAutoRebalance}
                  />
                </div>
              </div>

              {/* Resumo da Cascata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className="rounded-lg border border-purple-500/25 bg-purple-500/[0.06] px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase text-purple-300">
                    3. Fixos & Parcelas Reais
                  </span>
                  <strong className="text-sm font-black text-purple-300 tabular-nums">
                    {formatCurrency(totalFixosDoMes)}
                  </strong>
                  <span className="block text-[10px] text-muted-foreground">
                    {baseEntradas > 0
                      ? `${((totalFixosDoMes / baseEntradas) * 100).toFixed(1)}% da entrada (intocável)`
                      : "Valor exato do mês"}
                  </span>
                </div>

                <div className="rounded-lg border border-blue-500/25 bg-blue-500/[0.06] px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase text-blue-300">
                    4. Margem Livre Variável
                  </span>
                  <strong className="text-sm font-black text-blue-300 tabular-nums">
                    {formatCurrency(margemLivreVariavel)}
                  </strong>
                  <span className="block text-[10px] text-muted-foreground">
                    Distribuído: {formatCurrency(totalMetaVariavel)}
                  </span>
                </div>

                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase text-emerald-300">
                    Reserva Prevista ({metaPoupancaPct}%)
                  </span>
                  <strong className="text-sm font-black text-emerald-400 tabular-nums">
                    {formatCurrency(Math.max(0, baseEntradas - totalOrcadoFinal))}
                  </strong>
                  <span className="block text-[10px] text-muted-foreground">
                    Teto gastos: {formatCurrency(tetoTotalGastos)}
                  </span>
                </div>
              </div>

              {baseEntradas > 0 && totalFixosDoMes > tetoTotalGastos && (
                <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Seus compromissos fixos e parcelas deste mês ({formatCurrency(totalFixosDoMes)}) já superam {tetoGastosPct}% da sua média de entradas. Ajuste a meta de reserva ou confira os Marcos de Alívio na Previsão de Caixa.
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-border/40 bg-black/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-foreground">
                  Janela da Média Variável (apenas meses com dados)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Contas fixas e parcelas sempre usam o valor exato deste mês.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 3, 6].map((m) => (
                  <Button
                    key={m}
                    type="button"
                    size="sm"
                    variant={mesesHistorico === m ? "default" : "outline"}
                    onClick={() => setMesesHistorico(m)}
                    className={cn(
                      "h-8 px-3 text-xs",
                      mesesHistorico === m
                        ? "bg-primary text-primary-foreground font-bold"
                        : "bg-white/5 border-border/40 text-muted-foreground"
                    )}
                  >
                    {m} {m === 1 ? "Mês" : "Meses"}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Lista de Categorias */}
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Analisando contratos fixos e histórico variável...
            </div>
          ) : (
            <div className="rounded-xl border border-border/45 bg-black/25 overflow-hidden">
              <div className="grid grid-cols-[1fr_95px_125px] sm:grid-cols-[1.5fr_135px_155px_135px_44px] items-center gap-3 px-4 py-2.5 bg-white/[0.03] border-b border-border/35 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <span>Categoria (clique p/ Raio-X)</span>
                <span className="text-right text-purple-300">🔒 Fixo Real</span>
                <span className="text-right text-blue-300">🎯 Meta Variável</span>
                <span className="hidden sm:block text-right">Teto Total</span>
                <span className="hidden sm:block text-center">🔒</span>
              </div>

              <div className="divide-y divide-border/30">
                {itens.map((item) => {
                  const tetoTotal = item.pisoFixoMes + item.metaVariavel;
                  const isExpanded = expandedIds.has(item.categoriaId);
                  const hasAnyDetail =
                    item.itensFixos.length > 0 || item.itensVariaveis.length > 0;

                  return (
                    <div key={item.categoriaId}>
                      <div className="grid grid-cols-[1fr_95px_125px] sm:grid-cols-[1.5fr_135px_155px_135px_44px] items-center gap-3 px-4 py-3 hover:bg-white/[0.02]">
                        <button
                          type="button"
                          onClick={() => hasAnyDetail && toggleExpand(item.categoriaId)}
                          className={cn(
                            "flex items-center gap-2.5 min-w-0 text-left",
                            hasAnyDetail ? "cursor-pointer group" : "cursor-default"
                          )}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.categoriaCor || "#94a3b8" }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-foreground truncate flex items-center gap-1.5">
                              <span className="truncate group-hover:underline">
                                {item.categoriaNome}
                              </span>
                              {hasAnyDetail && (
                                <ChevronDown
                                  className={cn(
                                    "h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform",
                                    isExpanded && "rotate-180 text-foreground"
                                  )}
                                />
                              )}
                            </p>
                            <p className="text-[10px] text-muted-foreground tabular-nums">
                              Hist. variável: {formatCurrency(item.mediaVariavelHistorica)}/mês
                            </p>
                          </div>
                        </button>

                        {/* Fixo Real (Intocável) */}
                        <div className="text-right text-xs font-extrabold text-purple-300 tabular-nums">
                          {formatCurrency(item.pisoFixoMes)}
                        </div>

                        {/* Meta Variável (Editável) */}
                        <div className="flex justify-end">
                          <Input
                            type="number"
                            min={0}
                            step="20"
                            value={item.metaVariavel}
                            onChange={(e) =>
                              handleMetaVariavelChange(
                                item.categoriaId,
                                Number(e.target.value)
                              )
                            }
                            className="h-8 w-28 bg-black/60 border-blue-500/35 text-right text-xs font-extrabold text-foreground tabular-nums focus:border-blue-400"
                          />
                        </div>

                        {/* Teto Total */}
                        <div className="hidden sm:block text-right tabular-nums">
                          <div className="text-xs font-extrabold text-foreground">
                            {formatCurrency(tetoTotal)}
                          </div>
                          {baseEntradas > 0 && (
                            <div className="text-[10px] text-muted-foreground">
                              {((tetoTotal / baseEntradas) * 100).toFixed(1)}% renda
                            </div>
                          )}
                        </div>

                        {/* Cadeado */}
                        <div className="hidden sm:flex justify-center">
                          {mode === "especialistas" && (
                            <button
                              type="button"
                              onClick={() => toggleLock(item.categoriaId)}
                              className={cn(
                                "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                                item.locked
                                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                  : "text-muted-foreground hover:text-foreground hover:bg-white/10"
                              )}
                              title={
                                item.locked
                                  ? "Destravar meta variável"
                                  : "Travar meta variável no rebalanceamento"
                              }
                            >
                              {item.locked ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Raio-X em 2 Colunas: Fixo Real vs Variável Histórico */}
                      {isExpanded && hasAnyDetail && (
                        <div className="px-4 pb-3.5 pt-2 bg-black/35 border-t border-border/25 grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* Coluna Fixos */}
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                              🔒 Compromissos Fixos do Mês (Valor Exato — Sem Média)
                            </p>
                            {item.itensFixos.length === 0 ? (
                              <p className="text-xs text-muted-foreground/70">
                                Nenhum contrato fixo ou parcela neste mês.
                              </p>
                            ) : (
                              item.itensFixos.map((f, idx) => (
                                <div
                                  key={`${item.categoriaId}-fix-${idx}`}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-purple-500/20 bg-purple-500/[0.05] px-2.5 py-1.5 text-xs"
                                >
                                  <span className="truncate text-foreground/90 flex items-center gap-1.5">
                                    <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-300 shrink-0">
                                      {ORIGEM_LABEL[f.origem] || f.origem}
                                    </span>
                                    <span className="truncate">{f.nome}</span>
                                  </span>
                                  <strong className="tabular-nums text-purple-200 shrink-0">
                                    {formatCurrency(f.valor)}
                                  </strong>
                                </div>
                              ))
                            )}
                          </div>

                          {/* Coluna Variáveis */}
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                              🎯 Gastos Variáveis / Controláveis (Média Real — Onde Cortar)
                            </p>
                            {item.itensVariaveis.length === 0 ? (
                              <p className="text-xs text-muted-foreground/70">
                                Sem gastos variáveis no histórico desta janela.
                              </p>
                            ) : (
                              item.itensVariaveis.map((v, idx) => (
                                <div
                                  key={`${item.categoriaId}-var-${idx}`}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-blue-500/20 bg-blue-500/[0.05] px-2.5 py-1.5 text-xs"
                                >
                                  <span className="truncate text-foreground/90">
                                    {v.nome}
                                  </span>
                                  <strong className="tabular-nums text-blue-200 shrink-0">
                                    {formatCurrency(v.valor)}/mês
                                  </strong>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <DialogFooter className="p-4 px-5 border-t border-border/35 bg-black/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                Orçamento Total (Fixo + Var)
              </span>
              <strong className="text-base font-black text-foreground tabular-nums">
                {formatCurrency(totalOrcadoFinal)}
              </strong>
            </div>

            {baseEntradas > 0 && (
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                  Sobre Média de Entradas
                </span>
                <strong
                  className={cn(
                    "text-sm font-extrabold tabular-nums",
                    pctSobreEntradas > tetoGastosPct + 0.5
                      ? "text-red-400"
                      : "text-emerald-400"
                  )}
                >
                  {pctSobreEntradas.toFixed(1)}% (meta ≤ {tetoGastosPct}%)
                </strong>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="border-border/50"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmar}
              disabled={salvarLoteMutation.isPending || totalOrcadoFinal <= 0}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
            >
              {salvarLoteMutation.isPending
                ? "Salvando..."
                : "Aplicar Orçamento"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
