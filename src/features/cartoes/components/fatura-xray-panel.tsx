"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Layers,
  RefreshCcw,
  Search,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import { useFaturasQuery } from "../hooks/use-cartoes-query";
import { CartaoCredito, FaturaCartao, Parcela, StatusFatura } from "../types";
import { usePrivacy } from "@/hooks/use-privacy";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency as rawFormatCurrency } from "@/lib/utils";

const MESES_CURTOS = [
  "",
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const MESES_LONGOS = [
  "",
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

type TipoFilter = "TODOS" | "RECORRENTE" | "PARCELADO" | "AVULSO";

const STATUS_STYLE: Record<
  StatusFatura,
  { badge: string; dot: string; label: string }
> = {
  PAGA: {
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    dot: "bg-emerald-400",
    label: "PAGA",
  },
  FECHADA: {
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    label: "FECHADA",
  },
  ABERTA: {
    badge: "border-blue-500/30 bg-blue-500/10 text-blue-300",
    dot: "bg-blue-400",
    label: "ABERTA",
  },
  ATRASADA: {
    badge: "border-red-500/30 bg-red-500/10 text-red-400",
    dot: "bg-red-400",
    label: "ATRASADA",
  },
};

function getParcelaCategory(p: Parcela): Exclude<TipoFilter, "TODOS"> {
  if (p.isRecorrente) return "RECORRENTE";
  if (p.totalParcelas > 1) return "PARCELADO";
  return "AVULSO";
}

function formatIsoDate(iso: string) {
  if (!iso) return "-";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function FaturaXrayPanel({ cartao }: { cartao: CartaoCredito }) {
  const { privacyMode } = usePrivacy();
  const { data: faturasRaw = [], isLoading } = useFaturasQuery(cartao.id);

  const [selectedFaturaId, setSelectedFaturaId] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<TipoFilter>("TODOS");
  const [searchTerm, setSearchTerm] = useState("");

  const formatMoney = (value: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(value);

  // Ordena cronologicamente (mais antiga -> mais futura)
  const faturas = useMemo(() => {
    return [...faturasRaw].sort((a, b) => {
      if (a.anoReferencia !== b.anoReferencia) {
        return a.anoReferencia - b.anoReferencia;
      }
      return a.mesReferencia - b.mesReferencia;
    });
  }, [faturasRaw]);

  // Ao trocar de cartão ou carregar faturas, foca na fatura mais relevante (ATRASADA > FECHADA > ABERTA > última)
  useEffect(() => {
    setTypeFilter("TODOS");
    setSearchTerm("");
    if (faturas.length === 0) {
      setSelectedFaturaId(null);
      return;
    }
    const atrasada = faturas.find((f) => f.status === "ATRASADA");
    const fechada = faturas.find((f) => f.status === "FECHADA");
    const aberta = faturas.find((f) => f.status === "ABERTA");
    const target = atrasada || fechada || aberta || faturas[faturas.length - 1];
    setSelectedFaturaId(target.id);
  }, [cartao.id, faturas]);

  const activeFatura: FaturaCartao | undefined = useMemo(() => {
    if (faturas.length === 0) return undefined;
    return faturas.find((f) => f.id === selectedFaturaId) || faturas[0];
  }, [faturas, selectedFaturaId]);

  const filteredParcelas = useMemo(() => {
    if (!activeFatura) return [];
    const q = searchTerm.trim().toLowerCase();
    return (activeFatura.parcelas || []).filter((p) => {
      const cat = getParcelaCategory(p);
      if (typeFilter !== "TODOS" && cat !== typeFilter) return false;
      if (q && !p.descricaoTransacao.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeFatura, typeFilter, searchTerm]);

  const toggleTypeFilter = (t: TipoFilter) => {
    setTypeFilter((prev) => (prev === t && t !== "TODOS" ? "TODOS" : t));
  };

  const renderStatusIcon = (status: StatusFatura) => {
    if (status === "PAGA") return <CheckCircle2 className="h-3.5 w-3.5" />;
    if (status === "ATRASADA") return <XCircle className="h-3.5 w-3.5" />;
    return <Clock className="h-3.5 w-3.5" />;
  };

  return (
    <section className="glass-panel rounded-2xl border border-border/60 overflow-hidden">
      {/* Cabeçalho do Raio-X */}
      <div className="px-5 py-4 border-b border-border/40 bg-gradient-to-b from-white/[0.03] to-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-foreground flex items-center gap-2">
            <CreditCard className="h-4.5 w-4.5 text-foreground/80" />
            Raio-X de Faturas · {cartao.bandeira}
            <span className="text-xs font-medium text-muted-foreground">
              ({cartao.contaNome})
            </span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Fecha dia {cartao.diaFechamento} (em {cartao.diasParaFechar}{" "}
            {cartao.diasParaFechar === 1 ? "dia" : "dias"}) · Vencimento dia{" "}
            {cartao.diaVencimento} · Melhor dia de compra: {cartao.melhorDiaCompra}
          </p>
        </div>

        {activeFatura && (
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                STATUS_STYLE[activeFatura.status]?.badge || STATUS_STYLE.ABERTA.badge
              )}
            >
              {renderStatusIcon(activeFatura.status)}
              {STATUS_STYLE[activeFatura.status]?.label || activeFatura.status}
            </span>

            {activeFatura.status !== "PAGA" && (
              <Link href="/contas">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 border-border/60 bg-white/5 text-xs font-semibold gap-1.5 hover:bg-primary hover:text-primary-foreground hover:border-primary"
                >
                  Pagar em Contas a Pagar
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Conteúdo */}
      {isLoading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          Carregando faturas de {cartao.bandeira}...
        </div>
      ) : faturas.length === 0 || !activeFatura ? (
        <div className="py-16 px-4 text-center">
          <CreditCard className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm font-semibold text-foreground">
            Nenhuma fatura registrada para este cartão ainda.
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Lance uma compra no cartão para acompanhar a timeline de faturas e parcelas futuras.
          </p>
        </div>
      ) : (
        <>
          {/* Timeline Horizontal de Meses */}
          <div className="flex gap-2 overflow-x-auto px-5 py-3.5 border-b border-border/40 bg-black/25">
            {faturas.map((f) => {
              const isSelected = f.id === activeFatura.id;
              const style = STATUS_STYLE[f.status] || STATUS_STYLE.ABERTA;
              const shortYear = String(f.anoReferencia).slice(-2);

              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSelectedFaturaId(f.id);
                    setTypeFilter("TODOS");
                  }}
                  className={cn(
                    "min-w-[130px] shrink-0 rounded-xl border px-3 py-2.5 text-left transition-all",
                    isSelected
                      ? "border-white/50 bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
                      : "border-border/50 bg-white/[0.02] hover:border-border hover:bg-white/[0.04]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-foreground">
                      {MESES_CURTOS[f.mesReferencia]}/{shortYear}
                    </span>
                    <span className={cn("h-2 w-2 rounded-full", style.dot)} />
                  </div>
                  <p className="text-sm font-extrabold tabular-nums text-foreground">
                    {formatMoney(f.valorTotal)}
                  </p>
                  <p className="text-[10px] font-semibold text-muted-foreground mt-0.5">
                    {style.label}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Composição + Lançamentos da Fatura Selecionada */}
          <div className="p-5 space-y-5">
            {/* Total + Resumo */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Fatura {MESES_LONGOS[activeFatura.mesReferencia]}{" "}
                  {activeFatura.anoReferencia} · Vencimento{" "}
                  {formatIsoDate(activeFatura.dataVencimento)}
                </p>
                <p className="text-2xl sm:text-3xl font-black tabular-nums text-foreground mt-1">
                  {formatMoney(activeFatura.valorTotal)}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {filteredParcelas.length} de {(activeFatura.parcelas || []).length}{" "}
                {(activeFatura.parcelas || []).length === 1
                  ? "lançamento"
                  : "lançamentos"}
              </p>
            </div>

            {/* Barra Empilhada + 3 Cards de Composição */}
            {(() => {
              const total = activeFatura.valorTotal || 0;
              const rec = activeFatura.totalRecorrente || 0;
              const parc = activeFatura.totalParcelado || 0;
              const avulso = activeFatura.totalUnico || 0;

              const pctRec = total > 0 ? Math.round((rec / total) * 100) : 0;
              const pctParc = total > 0 ? Math.round((parc / total) * 100) : 0;
              const pctAvulso =
                total > 0 ? Math.max(0, 100 - pctRec - pctParc) : 0;

              return (
                <div className="space-y-3">
                  <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden flex gap-0.5">
                    {pctRec > 0 && (
                      <div
                        className="h-full bg-purple-400 transition-all duration-300"
                        style={{ width: `${pctRec}%` }}
                        title={`Recorrentes: ${pctRec}%`}
                      />
                    )}
                    {pctParc > 0 && (
                      <div
                        className="h-full bg-blue-400 transition-all duration-300"
                        style={{ width: `${pctParc}%` }}
                        title={`Parcelados: ${pctParc}%`}
                      />
                    )}
                    {pctAvulso > 0 && (
                      <div
                        className="h-full bg-emerald-400 transition-all duration-300"
                        style={{ width: `${pctAvulso}%` }}
                        title={`Avulsos: ${pctAvulso}%`}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleTypeFilter("RECORRENTE")}
                      className={cn(
                        "rounded-xl border p-3 text-left flex items-center justify-between transition-all",
                        typeFilter === "RECORRENTE"
                          ? "border-purple-400/60 bg-purple-500/15"
                          : "border-purple-500/20 bg-purple-500/[0.06] hover:border-purple-400/40"
                      )}
                    >
                      <div>
                        <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-purple-300">
                          <RefreshCcw className="h-3 w-3" />
                          Recorrentes
                        </span>
                        <strong className="block text-base font-extrabold tabular-nums text-purple-300 mt-0.5">
                          {formatMoney(rec)}
                        </strong>
                      </div>
                      <span className="rounded-full border border-purple-500/30 bg-purple-500/15 px-2 py-0.5 text-[11px] font-bold text-purple-300 tabular-nums">
                        {pctRec}%
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleTypeFilter("PARCELADO")}
                      className={cn(
                        "rounded-xl border p-3 text-left flex items-center justify-between transition-all",
                        typeFilter === "PARCELADO"
                          ? "border-blue-400/60 bg-blue-500/15"
                          : "border-blue-500/20 bg-blue-500/[0.06] hover:border-blue-400/40"
                      )}
                    >
                      <div>
                        <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-blue-300">
                          <Layers className="h-3 w-3" />
                          Parcelados
                        </span>
                        <strong className="block text-base font-extrabold tabular-nums text-blue-300 mt-0.5">
                          {formatMoney(parc)}
                        </strong>
                      </div>
                      <span className="rounded-full border border-blue-500/30 bg-blue-500/15 px-2 py-0.5 text-[11px] font-bold text-blue-300 tabular-nums">
                        {pctParc}%
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleTypeFilter("AVULSO")}
                      className={cn(
                        "rounded-xl border p-3 text-left flex items-center justify-between transition-all",
                        typeFilter === "AVULSO"
                          ? "border-emerald-400/60 bg-emerald-500/15"
                          : "border-emerald-500/20 bg-emerald-500/[0.06] hover:border-emerald-400/40"
                      )}
                    >
                      <div>
                        <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-emerald-300">
                          <Zap className="h-3 w-3" />
                          Avulsos
                        </span>
                        <strong className="block text-base font-extrabold tabular-nums text-emerald-300 mt-0.5">
                          {formatMoney(avulso)}
                        </strong>
                      </div>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums">
                        {pctAvulso}%
                      </span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Barra de Busca + Chips */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar lançamento nesta fatura..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-9 pl-9 bg-black/40 border-border/50 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { value: "TODOS", label: "Todos" },
                    { value: "RECORRENTE", label: "Recorrentes" },
                    { value: "PARCELADO", label: "Parcelados" },
                    { value: "AVULSO", label: "Avulsos" },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => setTypeFilter(chip.value)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                      typeFilter === chip.value
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border/50 bg-transparent text-muted-foreground hover:border-border hover:text-foreground"
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lista de Lançamentos */}
            <div className="rounded-xl border border-border/45 bg-black/20 overflow-hidden">
              {filteredParcelas.length === 0 ? (
                <div className="py-10 px-4 text-center text-sm text-muted-foreground">
                  Nenhum lançamento encontrado nesta fatura com os filtros atuais.
                </div>
              ) : (
                <div className="divide-y divide-border/35">
                  {filteredParcelas.map((p) => {
                    const cat = getParcelaCategory(p);
                    const isUltimaParcela =
                      p.totalParcelas > 1 && p.numeroParcela === p.totalParcelas;

                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.025] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={cn(
                              "h-8 w-8 rounded-lg border flex items-center justify-center shrink-0",
                              cat === "RECORRENTE"
                                ? "border-purple-500/25 bg-purple-500/10 text-purple-300"
                                : cat === "PARCELADO"
                                ? "border-blue-500/25 bg-blue-500/10 text-blue-300"
                                : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                            )}
                          >
                            {cat === "RECORRENTE" ? (
                              <RefreshCcw className="h-3.5 w-3.5" />
                            ) : cat === "PARCELADO" ? (
                              <Layers className="h-3.5 w-3.5" />
                            ) : (
                              <Zap className="h-3.5 w-3.5" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {p.descricaoTransacao}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              {cat === "RECORRENTE" && (
                                <span className="rounded border border-purple-500/25 bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                                  Assinatura
                                </span>
                              )}
                              {cat === "PARCELADO" && (
                                <span className="rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-bold text-blue-300">
                                  Parcela {p.numeroParcela}/{p.totalParcelas}
                                </span>
                              )}
                              {cat === "AVULSO" && (
                                <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  Avulso
                                </span>
                              )}
                              {isUltimaParcela && (
                                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  Quita neste mês
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-sm font-extrabold tabular-nums text-foreground">
                            {formatMoney(p.valorParcela)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
