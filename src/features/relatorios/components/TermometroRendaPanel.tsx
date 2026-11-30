"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Flame,
  Gauge,
  RotateCcw,
  Zap,
} from "lucide-react";
import { usePrivacy } from "@/hooks/use-privacy";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency as rawFormatCurrency } from "@/lib/utils";
import type { CategoriaRelatorio } from "@/types";

interface TermometroRendaPanelProps {
  categorias: CategoriaRelatorio[];
  totalSaidas: number;
  totalEntradasMes: number;
  mediaMensalEntradas: number;
  onSelectCategoria?: (cat: CategoriaRelatorio) => void;
}

type BaseMode = "mes" | "media";

interface SpecialistRule {
  pilar: string;
  teto: number;
}

const STORAGE_KEY = "gf_termometro_tetos_v1";

function normalizeText(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function getDefaultSpecialistRule(nome: string): SpecialistRule {
  const n = normalizeText(nome);

  if (
    n.includes("moradia") ||
    n.includes("casa") ||
    n.includes("aluguel") ||
    n.includes("condominio") ||
    n.includes("habitacao") ||
    n.includes("energia") ||
    n.includes("agua")
  ) {
    return { pilar: "Essencial", teto: 30 };
  }
  if (
    n.includes("alimenta") ||
    n.includes("mercado") ||
    n.includes("supermercado") ||
    n.includes("feira") ||
    n.includes("comida")
  ) {
    return { pilar: "Essencial", teto: 15 };
  }
  if (
    n.includes("transporte") ||
    n.includes("carro") ||
    n.includes("veiculo") ||
    n.includes("combustivel") ||
    n.includes("uber") ||
    n.includes("mobilidade")
  ) {
    return { pilar: "Essencial", teto: 15 };
  }
  if (
    n.includes("saude") ||
    n.includes("farmacia") ||
    n.includes("medico") ||
    n.includes("plano") ||
    n.includes("academia")
  ) {
    return { pilar: "Essencial", teto: 10 };
  }
  if (
    n.includes("educa") ||
    n.includes("faculdade") ||
    n.includes("curso") ||
    n.includes("pos") ||
    n.includes("livro") ||
    n.includes("estudo")
  ) {
    return { pilar: "Desenvolvimento", teto: 10 };
  }
  if (
    n.includes("divida") ||
    n.includes("emprestimo") ||
    n.includes("financiamento") ||
    n.includes("juros")
  ) {
    return { pilar: "Compromissos", teto: 15 };
  }
  if (
    n.includes("assinatura") ||
    n.includes("streaming") ||
    n.includes("internet") ||
    n.includes("telefone") ||
    n.includes("celular")
  ) {
    return { pilar: "Estilo de Vida", teto: 5 };
  }
  if (
    n.includes("lazer") ||
    n.includes("restaurante") ||
    n.includes("viagem") ||
    n.includes("compra") ||
    n.includes("vestuario") ||
    n.includes("roupa") ||
    n.includes("pessoal") ||
    n.includes("entretenimento")
  ) {
    return { pilar: "Estilo de Vida", teto: 10 };
  }
  if (n.includes("investimento") || n.includes("reserva") || n.includes("poupanca")) {
    return { pilar: "Patrimônio", teto: 20 };
  }

  return { pilar: "Geral", teto: 10 };
}

export function TermometroRendaPanel({
  categorias,
  totalSaidas,
  totalEntradasMes,
  mediaMensalEntradas,
  onSelectCategoria,
}: TermometroRendaPanelProps) {
  const { privacyMode } = usePrivacy();
  const [baseMode, setBaseMode] = useState<BaseMode>("mes");
  const [collapsed, setCollapsed] = useState(false);
  const [customTetos, setCustomTetos] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setCustomTetos(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateTeto = (catKey: string, val: number) => {
    const clamped = Math.max(1, Math.min(100, Math.round(val)));
    setCustomTetos((prev) => {
      const next = { ...prev, [catKey]: clamped };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const resetTetos = () => {
    setCustomTetos({});
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const formatMoney = (value: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(value);

  const hasCustomTetos = Object.keys(customTetos).length > 0;
  const baseRenda = baseMode === "mes" ? totalEntradasMes : mediaMensalEntradas;
  const hasBase = baseRenda > 0;

  const totalPctRenda = hasBase ? (totalSaidas / baseRenda) * 100 : 0;

  const enrichedCats = useMemo(() => {
    if (!hasBase) return [];
    return categorias
      .map((cat) => {
        const key = String(cat.categoriaId ?? normalizeText(cat.nome));
        const rule = getDefaultSpecialistRule(cat.nome);
        const teto = customTetos[key] ?? rule.teto;
        const pctRenda = (cat.totalCategoria / baseRenda) * 100;
        const diffPP = pctRenda - teto;
        const tetoReais = (baseRenda * teto) / 100;
        const excessoReais = Math.max(0, cat.totalCategoria - tetoReais);
        const folgaReais = Math.max(0, tetoReais - cat.totalCategoria);
        const status: "over" | "warn" | "ok" =
          pctRenda > teto ? "over" : pctRenda >= teto * 0.85 ? "warn" : "ok";

        return {
          cat,
          key,
          pilar: rule.pilar,
          teto,
          pctRenda,
          diffPP,
          tetoReais,
          excessoReais,
          folgaReais,
          status,
        };
      })
      .sort((a, b) => b.pctRenda - a.pctRenda);
  }, [categorias, baseRenda, hasBase, customTetos]);

  const extrapolated = useMemo(
    () => enrichedCats.filter((c) => c.status === "over"),
    [enrichedCats]
  );

  if (categorias.length === 0) return null;

  return (
    <section className="glass-panel rounded-2xl border border-border/60 overflow-hidden">
      {/* Cabeçalho */}
      <div className="px-5 py-4 border-b border-border/40 bg-gradient-to-b from-white/[0.03] to-transparent flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl border border-white/10 bg-white/[0.04] text-foreground/85 shrink-0 mt-0.5">
            <Gauge className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-foreground">
                Termômetro sobre o que Entrou no Mês
              </h2>
              {hasBase && extrapolated.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10.5px] font-bold text-red-400">
                  <Flame className="h-3 w-3" />
                  {extrapolated.length}{" "}
                  {extrapolated.length === 1 ? "extrapolando" : "extrapolando"}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Percentual de cada categoria sobre sua entrada de caixa, comparado às faixas recomendadas por especialistas (Regra 50/30/20).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de Base (Entradas do Mês vs Média Mensal) */}
          <div className="inline-flex rounded-xl border border-border/50 bg-black/50 p-1 text-xs">
            <button
              type="button"
              onClick={() => setBaseMode("mes")}
              className={cn(
                "rounded-lg px-2.5 py-1.5 font-semibold transition-all whitespace-nowrap",
                baseMode === "mes"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Entradas do Mês ({formatMoney(totalEntradasMes)})
            </button>
            <button
              type="button"
              onClick={() => setBaseMode("media")}
              className={cn(
                "rounded-lg px-2.5 py-1.5 font-semibold transition-all whitespace-nowrap",
                baseMode === "media"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Média Mensal ({formatMoney(mediaMensalEntradas)})
            </button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((c) => !c)}
            className="h-9 w-9 text-muted-foreground hover:text-foreground border border-border/40 bg-white/[0.03]"
            title={collapsed ? "Expandir termômetro" : "Recolher termômetro"}
          >
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform",
                collapsed && "-rotate-90"
              )}
            />
          </Button>
        </div>
      </div>

      {!collapsed && (
        <>
          {!hasBase ? (
            <div className="p-6 text-center space-y-3">
              <AlertTriangle className="h-8 w-8 text-amber-400/80 mx-auto" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {baseMode === "mes"
                    ? "Nenhuma entrada registrada neste mês ainda."
                    : "Sem histórico de entradas suficiente para calcular a média mensal."}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {baseMode === "mes" && mediaMensalEntradas > 0
                    ? "Como você não tem salário fixo, pode usar sua Média Mensal de Entradas como base temporária."
                    : "Assim que houver entradas recebidas no período, o termômetro calculará os percentuais automaticamente."}
                </p>
              </div>
              {baseMode === "mes" && mediaMensalEntradas > 0 && (
                <Button
                  size="sm"
                  onClick={() => setBaseMode("media")}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
                >
                  Usar Média Mensal ({formatMoney(mediaMensalEntradas)})
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Faixa Resumo: Termômetro Geral + Alertas */}
              <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4 p-5 border-b border-border/40 bg-black/20">
                {/* Termômetro Geral */}
                <div className="rounded-xl border border-border/50 bg-white/[0.025] p-4 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {baseMode === "mes"
                          ? "Comprometimento sobre Entradas do Mês"
                          : "Comprometimento sobre Média Mensal"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                        {formatMoney(totalSaidas)} gastos de {formatMoney(baseRenda)} de base
                      </p>
                    </div>
                    <span
                      className={cn(
                        "text-2xl sm:text-3xl font-black tabular-nums",
                        totalPctRenda > 85
                          ? "text-red-400"
                          : totalPctRenda > 70
                          ? "text-amber-300"
                          : "text-emerald-400"
                      )}
                    >
                      {totalPctRenda.toFixed(1)}%
                    </span>
                  </div>

                  <div className="my-3">
                    <div className="relative h-3 w-full rounded-full border border-white/10 bg-gradient-to-r from-emerald-500/20 via-amber-500/20 to-red-500/25 overflow-visible">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          totalPctRenda > 85
                            ? "bg-red-500"
                            : totalPctRenda > 70
                            ? "bg-amber-400"
                            : "bg-emerald-400"
                        )}
                        style={{ width: `${Math.min(100, totalPctRenda)}%` }}
                      />
                      <div
                        className="absolute -top-1 -bottom-1 w-0.5 bg-white/80 rounded-full"
                        style={{ left: "80%" }}
                        title="Teto saudável: 80% (20% para investir/reserva)"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1.5">
                      <span>0% · Ideal até 70%</span>
                      <span className="font-semibold text-foreground/80">
                        80% · Teto Especialistas
                      </span>
                      <span>100%</span>
                    </div>
                  </div>
                </div>

                {/* Quadro de Alertas */}
                <div
                  className={cn(
                    "rounded-xl border p-4 flex flex-col justify-between gap-2",
                    extrapolated.length > 0
                      ? "border-red-500/30 bg-red-500/[0.08]"
                      : "border-emerald-500/30 bg-emerald-500/[0.08]"
                  )}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    {extrapolated.length > 0 ? (
                      <>
                        <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
                        <span className="text-red-300">
                          {extrapolated.length}{" "}
                          {extrapolated.length === 1
                            ? "categoria extrapolando o teto"
                            : "categorias extrapolando o teto"}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span className="text-emerald-300">
                          Todas as categorias dentro da faixa recomendada
                        </span>
                      </>
                    )}
                  </div>

                  {extrapolated.length > 0 ? (
                    <div className="space-y-1 text-xs text-red-200/90 max-h-24 overflow-y-auto pr-1">
                      {extrapolated.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => onSelectCategoria?.(item.cat)}
                          className="block w-full text-left hover:underline"
                        >
                          • <strong>{item.cat.nome}</strong>: {item.pctRenda.toFixed(1)}% da
                          renda (teto {item.teto}% ·{" "}
                          <strong>+{formatMoney(item.excessoReais)}</strong>)
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-emerald-200/85">
                      Nenhum gasto ultrapassou o limite recomendado para a base de{" "}
                      <strong>{formatMoney(baseRenda)}</strong>.
                    </p>
                  )}
                </div>
              </div>

              {/* Lista de Termômetros por Categoria */}
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Diagnóstico por Categoria (% sobre o que entrou · linha branca = teto especialista · clique para abrir detalhes)
                  </span>
                  {hasCustomTetos && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={resetTetos}
                      className="h-7 px-2.5 text-[11px] border-border/50 bg-white/5 gap-1.5"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar padrão especialistas
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {enrichedCats.map((item) => {
                    const scaleMax = Math.max(item.teto * 1.45, item.pctRenda * 1.08, 30);
                    const barW = Math.min(100, (item.pctRenda / scaleMax) * 100);
                    const pinPos = Math.min(98, (item.teto / scaleMax) * 100);

                    const barColor =
                      item.status === "over"
                        ? "bg-red-500"
                        : item.status === "warn"
                        ? "bg-amber-400"
                        : "bg-emerald-400";

                    const pctTextColor =
                      item.status === "over"
                        ? "text-red-400"
                        : item.status === "warn"
                        ? "text-amber-300"
                        : "text-emerald-400";

                    return (
                      <div
                        key={item.key}
                        className={cn(
                          "rounded-xl border p-3.5 transition-all",
                          item.status === "over"
                            ? "border-red-500/35 bg-red-500/[0.04]"
                            : item.status === "warn"
                            ? "border-amber-500/30 bg-amber-500/[0.03]"
                            : "border-border/45 bg-white/[0.02]"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3 mb-2.5">
                          <button
                            type="button"
                            onClick={() => onSelectCategoria?.(item.cat)}
                            className="text-left min-w-0 group"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: item.cat.cor || "#94a3b8",
                                }}
                              />
                              <span className="text-sm font-bold text-foreground group-hover:underline truncate">
                                {item.cat.nome}
                              </span>
                              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                {item.pilar}
                              </span>
                            </div>
                            <div className="mt-1">
                              {item.status === "over" ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold text-red-400">
                                  <Flame className="h-2.5 w-2.5" />
                                  Extrapolou +{item.diffPP.toFixed(1)} p.p.
                                </span>
                              ) : item.status === "warn" ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                  <Zap className="h-2.5 w-2.5" />
                                  No limite
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  Saudável
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="text-right shrink-0 tabular-nums">
                            <div className={cn("text-base font-black", pctTextColor)}>
                              {item.pctRenda.toFixed(1)}%
                              <span className="text-[10.5px] font-semibold text-muted-foreground ml-1">
                                da renda
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatMoney(item.cat.totalCategoria)} ·{" "}
                              {item.cat.percentual.toFixed(0)}% dos gastos
                            </div>
                          </div>
                        </div>

                        {/* Barra Termômetro com Marcador do Teto */}
                        <div className="relative h-2 w-full rounded-full bg-white/[0.07] mb-2.5">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-300",
                              barColor
                            )}
                            style={{ width: `${barW}%` }}
                          />
                          <div
                            className="absolute -top-1 -bottom-1 w-0.5 bg-white rounded-full shadow-[0_0_6px_rgba(255,255,255,0.8)]"
                            style={{ left: `${pinPos}%` }}
                            title={`Teto especialista: ${item.teto}% (${formatMoney(item.tetoReais)})`}
                          />
                        </div>

                        {/* Rodapé com edição de teto */}
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground flex-wrap">
                          <label className="inline-flex items-center gap-1.5">
                            <span>Teto:</span>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={item.teto}
                              onChange={(e) =>
                                updateTeto(item.key, Number(e.target.value))
                              }
                              className="w-12 rounded-md border border-border/60 bg-black/50 px-1.5 py-0.5 text-center text-[11px] font-bold text-foreground outline-none focus:border-white/40"
                            />
                            <span className="tabular-nums">
                              % ({formatMoney(item.tetoReais)})
                            </span>
                          </label>

                          <span className="tabular-nums font-semibold">
                            {item.status === "over" ? (
                              <span className="text-red-400">
                                +{formatMoney(item.excessoReais)} acima
                              </span>
                            ) : (
                              <span className="text-emerald-400/90">
                                Folga {formatMoney(item.folgaReais)}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
