"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  Loader2,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePrivacy } from "@/hooks/use-privacy";
import {
  PrevisaoMesResponse,
  useLimparAjustesPrevisao,
  usePrevisaoCaixa,
  useSalvarAjustePrevisao,
} from "@/hooks/use-previsao";
import { formatCurrency } from "@/lib/utils";

type Cenario = "otimista" | "realista" | "conservador";

const MESES_PT = [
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

function formatMesLabel(mesKey: string) {
  const [y, m] = mesKey.split("-").map(Number);
  if (!y || !m) return mesKey;
  return `${MESES_PT[m - 1]}/${String(y).slice(-2)}`;
}

const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

interface MesSimulado {
  raw: PrevisaoMesResponse;
  label: string;
  saldoInicial: number;
  receitasFixas: number;
  receitasVariaveis: number;
  totalReceitas: number;
  despesasFixas: number;
  cartaoParcelado: number;
  despesasVariaveis: number;
  totalDespesas: number;
  ajusteEntrada: number;
  ajusteSaida: number;
  saldoFinal: number;
  resultadoMes: number;
}

export default function PrevisaoPage() {
  const router = useRouter();
  const { privacyMode } = usePrivacy();
  const [horizonte, setHorizonte] = useState<6 | 12>(12);
  const [cenario, setCenario] = useState<Cenario>("realista");
  const [incluirEntradasVariaveis, setIncluirEntradasVariaveis] = useState(true);
  const [selectedMesKey, setSelectedMesKey] = useState<string | null>(null);

  const [draftEntrada, setDraftEntrada] = useState<string>("0");
  const [draftSaida, setDraftSaida] = useState<string>("0");

  const { data, isLoading } = usePrevisaoCaixa(horizonte);
  const salvarAjusteMutation = useSalvarAjustePrevisao();
  const limparAjustesMutation = useLimparAjustesPrevisao();

  const moneyClass = `tabular-nums transition-all duration-200 ${
    privacyMode ? "privacy-blur" : ""
  }`;

  // Recalcula cascata instantaneamente conforme cenário + toggle de entradas variáveis
  const mesesSimulados = useMemo<MesSimulado[]>(() => {
    if (!data?.meses?.length) return [];
    const multRecVar =
      cenario === "otimista" ? 1.1 : cenario === "conservador" ? 0.85 : 1.0;
    const multDespVar =
      cenario === "otimista" ? 0.85 : cenario === "conservador" ? 1.15 : 1.0;

    let saldoCorrente = data.saldoAtual || 0;

    return data.meses.map((m) => {
      const receitasFixas = m.receitasFixas || 0;
      const baseRecVar = m.estimativaReceitaVariavel?.valor || 0;
      const receitasVariaveis = incluirEntradasVariaveis
        ? round2(baseRecVar * multRecVar)
        : 0;
      const totalReceitas = round2(receitasFixas + receitasVariaveis);

      const despesasFixas = m.despesasFixas || 0;
      const cartaoParcelado = m.despesasCartaoParcelado || 0;
      const baseDespVar = m.estimativaVariavel?.valor || 0;
      const despesasVariaveis = round2(baseDespVar * multDespVar);
      const totalDespesas = round2(
        despesasFixas + cartaoParcelado + despesasVariaveis
      );

      const ajusteEntrada = m.ajusteManual?.entrada || 0;
      const ajusteSaida = m.ajusteManual?.saida || 0;

      const saldoInicial = round2(saldoCorrente);
      const resultadoMes = round2(
        totalReceitas - totalDespesas + ajusteEntrada - ajusteSaida
      );
      const saldoFinal = round2(saldoInicial + resultadoMes);
      saldoCorrente = saldoFinal;

      return {
        raw: m,
        label: formatMesLabel(m.mes),
        saldoInicial,
        receitasFixas,
        receitasVariaveis,
        totalReceitas,
        despesasFixas,
        cartaoParcelado,
        despesasVariaveis,
        totalDespesas,
        ajusteEntrada,
        ajusteSaida,
        saldoFinal,
        resultadoMes,
      };
    });
  }, [data, cenario, incluirEntradasVariaveis]);

  // Seleciona automaticamente o primeiro mês cheio (ou o primeiro disponível)
  useEffect(() => {
    if (mesesSimulados.length === 0) return;
    if (!selectedMesKey || !mesesSimulados.some((m) => m.raw.mes === selectedMesKey)) {
      const preferred =
        mesesSimulados.length > 1 ? mesesSimulados[1].raw.mes : mesesSimulados[0].raw.mes;
      setSelectedMesKey(preferred);
    }
  }, [mesesSimulados, selectedMesKey]);

  const selectedMes = useMemo(
    () =>
      mesesSimulados.find((m) => m.raw.mes === selectedMesKey) ||
      mesesSimulados[0] ||
      null,
    [mesesSimulados, selectedMesKey]
  );

  // Sincroniza rascunho de ajuste manual quando muda o mês selecionado
  useEffect(() => {
    if (!selectedMes) return;
    setDraftEntrada(String(selectedMes.ajusteEntrada || 0));
    setDraftSaida(String(selectedMes.ajusteSaida || 0));
  }, [selectedMes?.raw.mes, selectedMes?.ajusteEntrada, selectedMes?.ajusteSaida]);

  const marcosPorMes = useMemo(() => {
    const map = new Map<string, number>();
    (data?.marcos || []).forEach((mc) => {
      map.set(mc.mes, (map.get(mc.mes) || 0) + (mc.valorMensalLiberado || 0));
    });
    return map;
  }, [data?.marcos]);

  // KPIs estratégicos
  const kpis = useMemo(() => {
    if (!data || mesesSimulados.length === 0) return null;
    const ultimo = mesesSimulados[mesesSimulados.length - 1];
    const deltaPeriodo = round2(ultimo.saldoFinal - data.saldoAtual);
    const menorMes = mesesSimulados.reduce(
      (min, cur) => (cur.saldoFinal < min.saldoFinal ? cur : min),
      mesesSimulados[0]
    );
    const mesesCheios = mesesSimulados.filter((m) => !m.raw.mesParcial);
    const divisor = mesesCheios.length > 0 ? mesesCheios.length : mesesSimulados.length;
    const somaResultado = (mesesCheios.length > 0 ? mesesCheios : mesesSimulados).reduce(
      (acc, m) => acc + m.resultadoMes,
      0
    );
    const mediaMensal = round2(somaResultado / divisor);

    const totaisPeriodo = mesesSimulados.reduce(
      (acc, m) => ({
        receitas: round2(acc.receitas + m.totalReceitas + m.ajusteEntrada),
        fixas: round2(acc.fixas + m.despesasFixas + m.ajusteSaida),
        cartao: round2(acc.cartao + m.cartaoParcelado),
        variaveis: round2(acc.variaveis + m.despesasVariaveis),
        totalSaidas: round2(acc.totalSaidas + m.totalDespesas + m.ajusteSaida),
      }),
      { receitas: 0, fixas: 0, cartao: 0, variaveis: 0, totalSaidas: 0 }
    );

    return { ultimo, deltaPeriodo, menorMes, mediaMensal, totaisPeriodo };
  }, [data, mesesSimulados]);

  const handleSalvarAjuste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMes) return;
    const [ano, mes] = selectedMes.raw.mes.split("-").map(Number);
    try {
      await salvarAjusteMutation.mutateAsync({
        ano,
        mes,
        ajusteEntrada: Math.max(0, parseFloat(draftEntrada.replace(",", ".")) || 0),
        ajusteSaida: Math.max(0, parseFloat(draftSaida.replace(",", ".")) || 0),
      });
      toast.success(`Ajuste salvo para ${selectedMes.label}!`);
    } catch {
      toast.error("Não foi possível salvar o ajuste manual.");
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex h-[55vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  if (!data || !kpis) return null;

  const multRecVar =
    cenario === "otimista" ? 1.1 : cenario === "conservador" ? 0.85 : 1.0;
  const multDespVar =
    cenario === "otimista" ? 0.85 : cenario === "conservador" ? 1.15 : 1.0;

  return (
    <AppLayout>
      <div className="flex-1 space-y-6 p-5 sm:p-8 max-w-[1600px] mx-auto">
        {/* Header & Controles */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/dashboard")}
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground -ml-2"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                Dashboard
              </Button>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Previsão de Caixa
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              4 camadas reais: Fixas &amp; Dívidas · Parcelas do Cartão · Variáveis Limpos · Entradas Variáveis &amp; Ajustes
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {mesesSimulados.some((m) => m.ajusteEntrada > 0 || m.ajusteSaida > 0) && (
              <button
                type="button"
                disabled={limparAjustesMutation.isPending}
                onClick={async () => {
                  await limparAjustesMutation.mutateAsync();
                  toast.success("Todos os ajustes manuais foram zerados!");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 transition-colors disabled:opacity-50"
                title="Zerar todos os ajustes manuais salvos"
              >
                <Trash2 size={13} />
                {limparAjustesMutation.isPending ? "Limpando..." : "Limpar ajustes"}
              </button>
            )}

            {/* Toggle Entradas Variáveis */}
            <button
              type="button"
              onClick={() => setIncluirEntradasVariaveis((v) => !v)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                incluirEntradasVariaveis
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-black/40 border-white/10 text-muted-foreground hover:text-foreground"
              }`}
              title="Incluir ou ocultar a média de entradas variáveis (ex: Dividendos) na projeção"
            >
              <Sparkles size={13} />
              Entradas Variáveis: {incluirEntradasVariaveis ? "ON" : "OFF"}
            </button>

            {/* Cenários */}
            <div className="inline-flex p-1 rounded-xl bg-black/40 border border-white/10 text-xs">
              {(
                [
                  { id: "otimista", label: "Otimista" },
                  { id: "realista", label: "Realista" },
                  { id: "conservador", label: "Conservador" },
                ] as { id: Cenario; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCenario(item.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    cenario === item.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Horizonte */}
            <div className="inline-flex p-1 rounded-xl bg-black/40 border border-white/10 text-xs">
              {([6, 12] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHorizonte(h)}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${
                    horizonte === h
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {h}M
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4 KPIs Estratégicos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-white/10 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Saldo Atual Real</span>
              <Wallet size={15} className="text-muted-foreground" />
            </div>
            <div className={`text-2xl font-extrabold text-foreground ${moneyClass}`}>
              {formatCurrency(data.saldoAtual)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Contas bancárias ativas (ponto de partida)
            </p>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-white/10 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Saldo Projetado ({horizonte}M)</span>
              {kpis.ultimo.saldoFinal >= 0 ? (
                <TrendingUp size={15} className="text-emerald-400" />
              ) : (
                <TrendingDown size={15} className="text-rose-400" />
              )}
            </div>
            <div
              className={`text-2xl font-extrabold ${
                kpis.ultimo.saldoFinal >= 0 ? "text-emerald-400" : "text-rose-400"
              } ${moneyClass}`}
            >
              {formatCurrency(kpis.ultimo.saldoFinal)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              <span
                className={`font-semibold ${
                  kpis.deltaPeriodo >= 0 ? "text-emerald-400" : "text-rose-400"
                } ${moneyClass}`}
              >
                {kpis.deltaPeriodo >= 0 ? "+" : ""}
                {formatCurrency(kpis.deltaPeriodo)}
              </span>{" "}
              até {kpis.ultimo.label}
            </p>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-white/10 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Menor Saldo (Ponto Crítico)</span>
              {kpis.menorMes.saldoFinal < 0 ? (
                <AlertTriangle size={15} className="text-rose-400" />
              ) : (
                <ShieldCheck size={15} className="text-sky-400" />
              )}
            </div>
            <div
              className={`text-2xl font-extrabold ${
                kpis.menorMes.saldoFinal < 0 ? "text-rose-400" : "text-sky-400"
              } ${moneyClass}`}
            >
              {formatCurrency(kpis.menorMes.saldoFinal)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Em <strong className="text-foreground">{kpis.menorMes.label}</strong> ·{" "}
              {kpis.menorMes.saldoFinal < 0 ? "Atenção: caixa negativo" : "Caixa saudável"}
            </p>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-white/10 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Sobra Média Mensal</span>
              {kpis.mediaMensal >= 0 ? (
                <ArrowUpRight size={15} className="text-emerald-400" />
              ) : (
                <ArrowDownRight size={15} className="text-rose-400" />
              )}
            </div>
            <div
              className={`text-2xl font-extrabold ${
                kpis.mediaMensal >= 0 ? "text-emerald-400" : "text-rose-400"
              } ${moneyClass}`}
            >
              {kpis.mediaMensal >= 0 ? "+" : ""}
              {formatCurrency(kpis.mediaMensal)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cenário <strong className="text-foreground capitalize">{cenario}</strong>
              {!incluirEntradasVariaveis ? " · sem entradas variáveis" : ""}
            </p>
          </div>
        </div>

        {/* Gráfico + Marcos de Alívio */}
        <div className="glass-panel p-5 sm:p-6 rounded-2xl border border-white/10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Evolução Projetada &amp; Marcos de Alívio ({horizonte} meses)
              </h2>
              <p className="text-xs text-muted-foreground">
                Curva de saldo acumulado vs. parcelas de cartão contratadas mês a mês
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
                Saldo Projetado
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-violet-400/60 inline-block" />
                Cartão Parcelado
              </span>
            </div>
          </div>

          {data.marcos && data.marcos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {data.marcos.slice(0, 6).map((mc, idx) => (
                <button
                  key={`${mc.mes}-${idx}`}
                  type="button"
                  onClick={() => setSelectedMesKey(mc.mes)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    mc.tipo === "DIVIDA"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
                      : "bg-violet-500/10 border-violet-500/30 text-violet-300 hover:bg-violet-500/20"
                  }`}
                >
                  <CheckCircle2 size={12} />
                  <span>
                    {formatMesLabel(mc.mes)}: {mc.titulo} (
                    <span className={moneyClass}>
                      +{formatCurrency(mc.valorMensalLiberado)}/mês
                    </span>
                    )
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={mesesSimulados}
                margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="saldoGradV3" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#a1a1aa"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#a1a1aa"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) =>
                    privacyMode ? "•••" : `R$ ${(v / 1000).toFixed(1)}k`
                  }
                />
                <ReferenceLine y={0} stroke="rgba(251,113,133,0.45)" strokeDasharray="4 4" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload as MesSimulado;
                    return (
                      <div className="rounded-xl bg-zinc-950/95 border border-white/15 p-3 shadow-2xl text-xs space-y-1.5 min-w-[210px]">
                        <div className="font-bold text-foreground flex items-center justify-between">
                          <span>{item.label}</span>
                          {item.raw.mesParcial && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-muted-foreground">
                              Restante ({item.raw.diasRestantesMes}d)
                            </span>
                          )}
                        </div>
                        <div className="flex justify-between text-emerald-400">
                          <span>Receitas:</span>
                          <strong className={moneyClass}>
                            +{formatCurrency(item.totalReceitas + item.ajusteEntrada)}
                          </strong>
                        </div>
                        <div className="flex justify-between text-rose-400">
                          <span>Fixas &amp; Dívidas:</span>
                          <strong className={moneyClass}>
                            -{formatCurrency(item.despesasFixas + item.ajusteSaida)}
                          </strong>
                        </div>
                        <div className="flex justify-between text-violet-300">
                          <span>Cartão Parcelado:</span>
                          <strong className={moneyClass}>
                            -{formatCurrency(item.cartaoParcelado)}
                          </strong>
                        </div>
                        <div className="flex justify-between text-amber-300">
                          <span>Variáveis Est.:</span>
                          <strong className={moneyClass}>
                            -{formatCurrency(item.despesasVariaveis)}
                          </strong>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-white/10 font-bold text-foreground">
                          <span>Saldo Final:</span>
                          <span
                            className={`${
                              item.saldoFinal >= 0 ? "text-emerald-400" : "text-rose-400"
                            } ${moneyClass}`}
                          >
                            {formatCurrency(item.saldoFinal)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="cartaoParcelado"
                  name="Cartão Parcelado"
                  fill="rgba(167,139,250,0.32)"
                  radius={[4, 4, 0, 0]}
                  barSize={22}
                />
                <Area
                  type="monotone"
                  dataKey="saldoFinal"
                  name="Saldo Projetado"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  fill="url(#saldoGradV3)"
                  dot={{ r: 3.5, fill: "#34d399", stroke: "#09090b", strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: "#34d399", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Split: Tabela Mensal + Raio-X das 4 Camadas */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Tabela Mensal */}
          <div className="xl:col-span-7 glass-panel p-5 rounded-2xl border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">Projeção Mês a Mês</h3>
                <p className="text-xs text-muted-foreground">
                  Clique em qualquer mês para inspecionar as 4 camadas e simular ajustes
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="text-left py-2.5 px-2">Mês</th>
                    <th className="text-right py-2.5 px-2">Receitas</th>
                    <th className="text-right py-2.5 px-2">Fixas + Dív.</th>
                    <th className="text-right py-2.5 px-2">Cartão Parc.</th>
                    <th className="text-right py-2.5 px-2">Variáveis</th>
                    <th className="text-right py-2.5 px-2 text-rose-300">Total Saídas</th>
                    <th className="text-right py-2.5 px-2">Saldo Final</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {mesesSimulados.map((m) => {
                    const isSel = selectedMes?.raw.mes === m.raw.mes;
                    const marcoValor = marcosPorMes.get(m.raw.mes);
                    const hasAjuste = m.ajusteEntrada > 0 || m.ajusteSaida > 0;
                    const totalSaidasMes = round2(m.totalDespesas + m.ajusteSaida);
                    return (
                      <tr
                        key={m.raw.mes}
                        onClick={() => setSelectedMesKey(m.raw.mes)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? "bg-white/[0.09]" : "hover:bg-white/[0.04]"
                        }`}
                      >
                        <td className="py-3 px-2 font-semibold text-foreground whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span>{m.label}</span>
                            {m.raw.mesParcial && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 text-muted-foreground">
                                Restante
                              </span>
                            )}
                            {marcoValor && (
                              <span
                                className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300"
                                title="Quitação neste mês"
                              >
                                Quita
                              </span>
                            )}
                            {hasAjuste && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300">
                                Ajuste
                              </span>
                            )}
                          </div>
                        </td>
                        <td className={`py-3 px-2 text-right font-semibold text-emerald-400 ${moneyClass}`}>
                          {formatCurrency(m.totalReceitas + m.ajusteEntrada)}
                        </td>
                        <td className={`py-3 px-2 text-right text-foreground ${moneyClass}`}>
                          {formatCurrency(m.despesasFixas + m.ajusteSaida)}
                        </td>
                        <td className={`py-3 px-2 text-right font-semibold text-violet-300 ${moneyClass}`}>
                          {formatCurrency(m.cartaoParcelado)}
                        </td>
                        <td className={`py-3 px-2 text-right text-amber-300 ${moneyClass}`}>
                          {formatCurrency(m.despesasVariaveis)}
                        </td>
                        <td className={`py-3 px-2 text-right font-bold text-rose-400 ${moneyClass}`}>
                          {formatCurrency(totalSaidasMes)}
                        </td>
                        <td
                          className={`py-3 px-2 text-right font-bold ${
                            m.saldoFinal >= 0 ? "text-emerald-400" : "text-rose-400"
                          } ${moneyClass}`}
                        >
                          {formatCurrency(m.saldoFinal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-white/15 bg-white/[0.03] font-bold text-xs">
                    <td className="py-3 px-2 text-foreground whitespace-nowrap">
                      Total ({horizonte}M)
                    </td>
                    <td className={`py-3 px-2 text-right text-emerald-400 ${moneyClass}`}>
                      {formatCurrency(kpis.totaisPeriodo.receitas)}
                    </td>
                    <td className={`py-3 px-2 text-right text-foreground ${moneyClass}`}>
                      {formatCurrency(kpis.totaisPeriodo.fixas)}
                    </td>
                    <td className={`py-3 px-2 text-right text-violet-300 ${moneyClass}`}>
                      {formatCurrency(kpis.totaisPeriodo.cartao)}
                    </td>
                    <td className={`py-3 px-2 text-right text-amber-300 ${moneyClass}`}>
                      {formatCurrency(kpis.totaisPeriodo.variaveis)}
                    </td>
                    <td className={`py-3 px-2 text-right text-rose-400 ${moneyClass}`}>
                      {formatCurrency(kpis.totaisPeriodo.totalSaidas)}
                    </td>
                    <td
                      className={`py-3 px-2 text-right ${
                        kpis.ultimo.saldoFinal >= 0 ? "text-emerald-400" : "text-rose-400"
                      } ${moneyClass}`}
                    >
                      {formatCurrency(kpis.ultimo.saldoFinal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Raio-X do Mês Selecionado */}
          {selectedMes && (
            <div className="xl:col-span-5 glass-panel p-5 rounded-2xl border border-white/15 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Calendar size={15} className="text-muted-foreground" />
                    Raio-X · {selectedMes.label}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {selectedMes.raw.mesParcial
                      ? `Mês atual — apenas pendências restantes (${selectedMes.raw.diasRestantesMes} dias)`
                      : "Detalhamento das 4 camadas projetadas"}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-muted-foreground">Resultado do mês</div>
                  <div
                    className={`text-sm font-bold ${
                      selectedMes.resultadoMes >= 0 ? "text-emerald-400" : "text-rose-400"
                    } ${moneyClass}`}
                  >
                    {selectedMes.resultadoMes >= 0 ? "+" : ""}
                    {formatCurrency(selectedMes.resultadoMes)}
                  </div>
                </div>
              </div>

              {/* Quadro Geral do Mês (Total Entradas vs Total Saídas) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-300/80 font-semibold">
                    Total Entradas
                  </div>
                  <div className={`text-sm font-extrabold text-emerald-400 mt-0.5 ${moneyClass}`}>
                    {formatCurrency(selectedMes.totalReceitas + selectedMes.ajusteEntrada)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                  <div className="text-[10px] uppercase tracking-wider text-rose-300/80 font-semibold">
                    Total Saídas (Tudo)
                  </div>
                  <div className={`text-sm font-extrabold text-rose-400 mt-0.5 ${moneyClass}`}>
                    {formatCurrency(selectedMes.totalDespesas + selectedMes.ajusteSaida)}
                  </div>
                </div>
              </div>

              {/* Camada 1: Receitas */}
              <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                  <span>1. Receitas Previstas</span>
                  <span className={moneyClass}>
                    {formatCurrency(selectedMes.totalReceitas + selectedMes.ajusteEntrada)}
                  </span>
                </div>
                <div className="space-y-1 text-[11px]">
                  {selectedMes.ajusteEntrada > 0 && (
                    <div className="flex items-center justify-between text-sky-300">
                      <span className="truncate pr-2">Ajuste manual (entrada extra)</span>
                      <strong className={moneyClass}>
                        +{formatCurrency(selectedMes.ajusteEntrada)}
                      </strong>
                    </div>
                  )}
                  {(selectedMes.raw.detalhamentoReceitasFixas || []).map((item, idx) => (
                    <div
                      key={`rf-${idx}`}
                      className="flex items-center justify-between text-muted-foreground"
                    >
                      <span className="truncate pr-2">{item.descricao}</span>
                      <strong className={`text-foreground ${moneyClass}`}>
                        {formatCurrency(item.valor)}
                      </strong>
                    </div>
                  ))}
                  {incluirEntradasVariaveis &&
                    (selectedMes.raw.estimativaReceitaVariavel?.porCategoria || []).map(
                      (cat) => (
                        <div
                          key={`rv-${cat.categoriaId}`}
                          className="flex items-center justify-between text-muted-foreground"
                        >
                          <span className="truncate pr-2">
                            {cat.nome}{" "}
                            <span className="text-[10px] text-emerald-400/80">(média var.)</span>
                          </span>
                          <strong className={`text-emerald-300 ${moneyClass}`}>
                            {formatCurrency(round2(cat.media * multRecVar))}
                          </strong>
                        </div>
                      )
                    )}
                  {(selectedMes.raw.detalhamentoReceitasFixas || []).length === 0 &&
                    (!incluirEntradasVariaveis ||
                      (selectedMes.raw.estimativaReceitaVariavel?.porCategoria || [])
                        .length === 0) && (
                      <p className="text-muted-foreground/70">
                        Nenhuma receita prevista neste mês.
                      </p>
                    )}
                </div>
              </div>

              {/* Camada 2: Fixas & Dívidas */}
              <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-rose-400">
                  <span>2. Fixas &amp; Dívidas</span>
                  <span className={moneyClass}>
                    {formatCurrency(selectedMes.despesasFixas + selectedMes.ajusteSaida)}
                  </span>
                </div>
                <div className="space-y-1 text-[11px] max-h-36 overflow-y-auto pr-1">
                  {selectedMes.ajusteSaida > 0 && (
                    <div className="flex items-center justify-between text-sky-300">
                      <span className="truncate pr-2">Ajuste manual (saída extra)</span>
                      <strong className={moneyClass}>
                        {formatCurrency(selectedMes.ajusteSaida)}
                      </strong>
                    </div>
                  )}
                  {(selectedMes.raw.detalhamentoDespesasFixas || []).length === 0 ? (
                    <p className="text-muted-foreground/70">
                      Nenhuma despesa fixa pendente neste mês.
                    </p>
                  ) : (
                    (selectedMes.raw.detalhamentoDespesasFixas || []).map((item, idx) => (
                      <div
                        key={`df-${idx}`}
                        className="flex items-center justify-between text-muted-foreground"
                      >
                        <span className="truncate pr-2">{item.descricao}</span>
                        <strong className={`text-foreground ${moneyClass}`}>
                          {formatCurrency(item.valor)}
                        </strong>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Camada 3: Compromissos do Cartão (Parcelados) */}
              <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-violet-300">
                  <span className="flex items-center gap-1.5">
                    <CreditCard size={13} />
                    3. Cartão Parcelado (Compromissos)
                  </span>
                  <span className={moneyClass}>
                    {formatCurrency(selectedMes.cartaoParcelado)}
                  </span>
                </div>
                <div className="space-y-1 text-[11px] max-h-32 overflow-y-auto pr-1">
                  {(selectedMes.raw.detalhamentoCartaoParcelado || []).length === 0 ? (
                    <p className="text-muted-foreground/70">
                      Sem parcelas de cartão pendentes neste mês.
                    </p>
                  ) : (
                    (selectedMes.raw.detalhamentoCartaoParcelado || []).map((item, idx) => (
                      <div
                        key={`cc-${idx}`}
                        className="flex items-center justify-between text-muted-foreground"
                      >
                        <span className="truncate pr-2">{item.descricao}</span>
                        <strong className={`text-violet-200 ${moneyClass}`}>
                          {formatCurrency(item.valor)}
                        </strong>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Camada 4: Variáveis Estimados (Média Limpa) */}
              <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>
                    4. Variáveis Estimados (média{" "}
                    {selectedMes.raw.estimativaVariavel?.mesesConsiderados || 0}M limpa)
                  </span>
                  <span className={moneyClass}>
                    {formatCurrency(selectedMes.despesasVariaveis)}
                  </span>
                </div>
                <div className="space-y-1 text-[11px] max-h-32 overflow-y-auto pr-1">
                  {(selectedMes.raw.estimativaVariavel?.porCategoria || []).length === 0 ? (
                    <p className="text-muted-foreground/70">
                      Sem estimativa variável restante neste mês.
                    </p>
                  ) : (
                    (selectedMes.raw.estimativaVariavel?.porCategoria || []).map((cat) => (
                      <div
                        key={`dv-${cat.categoriaId}`}
                        className="flex items-center justify-between text-muted-foreground"
                      >
                        <span className="truncate pr-2">{cat.nome}</span>
                        <strong className={`text-amber-200 ${moneyClass}`}>
                          {formatCurrency(round2(cat.media * multDespVar))}
                        </strong>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Ajustes Manuais do Mês */}
              <form
                onSubmit={handleSalvarAjuste}
                className="p-3.5 rounded-xl bg-white/[0.03] border border-white/15 space-y-3"
              >
                <div className="text-xs font-bold text-foreground">
                  Ajuste Manual em {selectedMes.label}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Entrada Extra (+ R$)
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={draftEntrada}
                      onChange={(e) => setDraftEntrada(e.target.value)}
                      className="bg-black/50 border-white/15 text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Saída Extra (- R$)
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={draftSaida}
                      onChange={(e) => setDraftSaida(e.target.value)}
                      className="bg-black/50 border-white/15 text-xs font-bold tabular-nums"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={salvarAjusteMutation.isPending}
                  className="w-full bg-primary text-primary-foreground hover:opacity-90 font-semibold"
                >
                  <Save size={13} className="mr-1.5" />
                  {salvarAjusteMutation.isPending ? "Salvando..." : "Salvar Ajuste neste Mês"}
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
