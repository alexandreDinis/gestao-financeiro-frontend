"use client";

import { useMemo, useState } from "react";
import {
  Coins,
  Pencil,
  PieChart,
  Plus,
  Shield,
  Target,
  TrendingUp,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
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
import { Conta } from "@/types";
import {
  useInvestimentosAtivos,
  useInvestimentosMovimentacoes,
  useInvestimentosMutations,
  useInvestimentosPosicoes,
  useInvestimentosResumo,
} from "../hooks/use-investimentos";
import {
  ClasseAtivo,
  PosicaoInvestimento,
  TipoMovimentacaoInvestimento,
} from "../types";

const CLASSES_ATIVOS: ClasseAtivo[] = [
  "ACAO",
  "FII",
  "ETF",
  "BDR",
  "CDB",
  "LCI",
  "LCA",
  "TESOURO",
  "FUNDO",
  "CRIPTO",
  "OUTRO",
];

const TIPOS_MOV: TipoMovimentacaoInvestimento[] = [
  "COMPRA",
  "VENDA",
  "APORTE",
  "RESGATE",
  "DIVIDENDO",
  "JCP",
  "RENDIMENTO",
  "BONIFICACAO",
  "DESDOBRAMENTO",
  "TAXA",
];

export function CarteiraAtivosPanel({
  contasInvestimento,
}: {
  contasInvestimento: Conta[];
}) {
  const { privacyMode } = usePrivacy();
  const formatMoney = (v: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(Number(v) || 0);

  const { data: resumo } = useInvestimentosResumo();
  const { data: ativos = [] } = useInvestimentosAtivos();
  const { data: posicoes = [] } = useInvestimentosPosicoes();
  const { data: movimentacoes = [] } = useInvestimentosMovimentacoes();
  const { criarAtivo, registrarMovimentacao, atualizarCotacao } =
    useInvestimentosMutations();

  const [subTab, setSubTab] = useState<"posicoes" | "movimentacoes">("posicoes");
  const [classeFilter, setClasseFilter] = useState<string>("ALL");

  // Modal Novo Ativo
  const [ativoModalOpen, setAtivoModalOpen] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [nomeAtivo, setNomeAtivo] = useState("");
  const [classe, setClasse] = useState<ClasseAtivo>("ACAO");
  const [emissor, setEmissor] = useState("");
  const [indexador, setIndexador] = useState("");
  const [taxaContratada, setTaxaContratada] = useState("");
  const [dataVencimento, setDataVencimento] = useState("");
  const [liquidez, setLiquidez] = useState("");

  // Modal Nova Movimentação / Provento
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [movAtivoId, setMovAtivoId] = useState("");
  const [movContaId, setMovContaId] = useState("");
  const [movTipo, setMovTipo] = useState<TipoMovimentacaoInvestimento>("COMPRA");
  const [movData, setMovData] = useState(new Date().toISOString().split("T")[0]);
  const [movQtd, setMovQtd] = useState("");
  const [movValorTotal, setMovValorTotal] = useState("");

  // Modal Atualizar Cotação
  const [cotacaoTarget, setCotacaoTarget] = useState<PosicaoInvestimento | null>(null);
  const [novoValorAtual, setNovoValorAtual] = useState("");

  const posicoesFiltradas = useMemo(() => {
    if (classeFilter === "ALL") return posicoes;
    if (classeFilter === "RF") {
      return posicoes.filter((p) =>
        ["CDB", "LCI", "LCA", "TESOURO"].includes(p.classe)
      );
    }
    if (classeFilter === "RV") {
      return posicoes.filter((p) =>
        ["ACAO", "ETF", "BDR"].includes(p.classe)
      );
    }
    return posicoes.filter((p) => p.classe === classeFilter);
  }, [posicoes, classeFilter]);

  const fmtDate = (iso?: string | null) => {
    if (!iso) return "—";
    try {
      return format(parseISO(iso), "dd/MM/yyyy", { locale: ptBR });
    } catch {
      return iso;
    }
  };

  const handleCriarAtivo = async () => {
    if (!codigo.trim() || !nomeAtivo.trim()) return;
    await criarAtivo.mutateAsync({
      codigo: codigo.trim().toUpperCase(),
      nome: nomeAtivo.trim(),
      classe,
      emissor: emissor.trim() || undefined,
      indexador: indexador.trim() || undefined,
      taxaContratada: taxaContratada ? Number(taxaContratada) : undefined,
      dataVencimento: dataVencimento || undefined,
      liquidez: liquidez.trim() || undefined,
    });
    setAtivoModalOpen(false);
    setCodigo("");
    setNomeAtivo("");
    setEmissor("");
    setIndexador("");
    setTaxaContratada("");
    setDataVencimento("");
    setLiquidez("");
  };

  const handleRegistrarMov = async () => {
    if (!movAtivoId || !movContaId || !movValorTotal) return;
    const total = Number(movValorTotal);
    const qtd = movQtd ? Number(movQtd) : undefined;
    await registrarMovimentacao.mutateAsync({
      ativoId: Number(movAtivoId),
      contaInvestimentoId: Number(movContaId),
      tipo: movTipo,
      data: movData,
      quantidade: qtd,
      precoUnitario: qtd && qtd > 0 ? total / qtd : undefined,
      valorTotal: total,
    });
    setMovModalOpen(false);
    setMovQtd("");
    setMovValorTotal("");
  };

  const handleSalvarCotacao = async () => {
    if (!cotacaoTarget || !novoValorAtual) return;
    await atualizarCotacao.mutateAsync({
      ativoId: cotacaoTarget.ativoId,
      contaInvestimentoId: cotacaoTarget.contaInvestimentoId,
      valorBrutoAtual: Number(novoValorAtual),
    });
    setCotacaoTarget(null);
    setNovoValorAtual("");
  };

  const isRendaFixa = ["CDB", "LCI", "LCA", "TESOURO"].includes(classe);
  const selectedAtivoMov = ativos.find((a) => String(a.id) === movAtivoId);
  const selectedContaMov = contasInvestimento.find((c) => String(c.id) === movContaId);

  return (
    <div className="space-y-6">
      {/* Metas Patrimoniais (R$ 74 mil Reserva e R$ 600 mil Patrimônio) */}
      {resumo && resumo.metas.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resumo.metas.map((m, idx) => {
            const isReserva = m.tipoMeta === "RESERVA_EMERGENCIA";
            return (
              <div
                key={m.metaId ?? `${m.tipoMeta}-${idx}`}
                className="glass-panel rounded-2xl p-5 border border-border/50 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {isReserva ? (
                      <Shield className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Target className="h-4 w-4 text-sky-400" />
                    )}
                    <span>{m.nome}</span>
                  </div>
                  <span
                    className={cn(
                      "text-xs font-bold px-2.5 py-0.5 rounded-full border",
                      isReserva
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : "bg-sky-500/15 text-sky-300 border-sky-500/30"
                    )}
                  >
                    {Number(m.percentualConcluido).toFixed(1)}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <span className="text-xl font-extrabold tabular-nums">
                    {formatMoney(m.valorAtual)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Alvo: {formatMoney(m.valorAlvo)} · Faltam {formatMoney(m.faltante)}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      isReserva ? "bg-emerald-400" : "bg-sky-400"
                    )}
                    style={{ width: `${Math.min(100, Number(m.percentualConcluido) || 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* KPIs de Carteira & Alocação */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5 border border-border/50 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
              Resultado & Proventos (12m)
            </span>
            <Coins className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <div className="text-[11px] text-muted-foreground">Resultado Ativos</div>
              <div
                className={cn(
                  "text-lg font-extrabold tabular-nums mt-0.5",
                  (resumo?.resultadoTotalValor ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                )}
              >
                {(resumo?.resultadoTotalValor ?? 0) >= 0 ? "+" : ""}
                {formatMoney(resumo?.resultadoTotalValor ?? 0)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {Number(resumo?.resultadoTotalPercentual ?? 0).toFixed(2)}% sobre PM
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Proventos 12m</div>
              <div className="text-lg font-extrabold tabular-nums text-emerald-400 mt-0.5">
                {formatMoney(resumo?.proventos12Meses ?? 0)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Média {formatMoney(resumo?.mediaMensalProventos ?? 0)}/mês
              </div>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 border border-border/50 space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5">
              <PieChart className="h-4 w-4 text-primary" />
              Alocação por Classe de Ativo
            </span>
            <span className="text-xs text-muted-foreground">
              Total em ativos: <strong>{formatMoney(resumo?.patrimonioAtivos ?? 0)}</strong>
            </span>
          </div>

          {!resumo?.alocacaoPorClasse?.length ? (
            <p className="text-xs text-muted-foreground py-3">
              Cadastre seus ativos (Ações, FIIs, CDBs, Tesouro) e movimentações para acompanhar a
              alocação percentual e o preço médio.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {resumo.alocacaoPorClasse.map((al) => (
                <div key={al.classe} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold">{al.classe}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {Number(al.percentual).toFixed(1)}% · {formatMoney(al.valor)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, Number(al.percentual) || 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Painel Principal: Posições por Ativo & Movimentações/Proventos */}
      <div className="glass-panel rounded-2xl p-5 border border-border/50 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant={subTab === "posicoes" ? "default" : "ghost"}
              onClick={() => setSubTab("posicoes")}
              className={
                subTab === "posicoes"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground"
              }
            >
              <TrendingUp className="h-4 w-4 mr-1.5" />
              Posições por Ativo ({posicoes.length})
            </Button>
            <Button
              size="sm"
              variant={subTab === "movimentacoes" ? "default" : "ghost"}
              onClick={() => setSubTab("movimentacoes")}
              className={
                subTab === "movimentacoes"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground"
              }
            >
              <Coins className="h-4 w-4 mr-1.5" />
              Proventos & Movimentações ({movimentacoes.length})
            </Button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAtivoModalOpen(true)}
              className="border-white/15 bg-white/5"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Novo Ativo
            </Button>
            <Button
              size="sm"
              onClick={() => setMovModalOpen(true)}
              disabled={ativos.length === 0 || contasInvestimento.length === 0}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Compra / Provento
            </Button>
          </div>
        </div>

        {subTab === "posicoes" ? (
          <>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: "ALL", label: "Todos" },
                { key: "RF", label: "CDB / LCI / Tesouro" },
                { key: "FII", label: "FIIs" },
                { key: "RV", label: "Ações / ETF / BDR" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setClasseFilter(f.key)}
                  className={cn(
                    "text-xs px-3 py-1 rounded-full border transition-colors",
                    classeFilter === f.key
                      ? "bg-primary text-primary-foreground border-primary font-semibold"
                      : "bg-white/5 text-muted-foreground border-white/10 hover:text-foreground"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {posicoesFiltradas.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground border border-dashed border-white/10 rounded-xl">
                Nenhuma posição cadastrada ainda. Clique em <strong>+ Novo Ativo</strong> e depois
                em <strong>+ Compra / Provento</strong> para montar sua carteira com preço médio.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="text-left py-2.5 px-3">Ativo</th>
                      <th className="text-left py-2.5 px-3">Classe / Detalhe</th>
                      <th className="text-right py-2.5 px-3">Qtd</th>
                      <th className="text-right py-2.5 px-3">Preço Médio</th>
                      <th className="text-right py-2.5 px-3">Valor Atual</th>
                      <th className="text-right py-2.5 px-3">Resultado</th>
                      <th className="text-right py-2.5 px-3">% Cart.</th>
                      <th className="text-right py-2.5 px-3">Cotação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posicoesFiltradas.map((p) => (
                      <tr key={p.id} className="border-b border-white/5 last:border-0">
                        <td className="py-3 px-3">
                          <div className="font-bold text-foreground">{p.codigo}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {p.nome} · {p.contaInvestimentoNome}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-muted-foreground">
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-foreground font-medium mr-1.5">
                            {p.classe}
                          </span>
                          {p.taxaContratada && p.indexador
                            ? `${p.taxaContratada}% ${p.indexador}`
                            : ""}
                          {p.dataVencimento ? ` · Venc. ${fmtDate(p.dataVencimento)}` : ""}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-xs">
                          {Number(p.quantidade).toLocaleString("pt-BR", {
                            maximumFractionDigits: 4,
                          })}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-xs">
                          {formatMoney(p.precoMedio)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-bold">
                          {formatMoney(p.valorBrutoAtual)}
                        </td>
                        <td
                          className={cn(
                            "py-3 px-3 text-right tabular-nums text-xs font-semibold",
                            p.resultadoValor >= 0 ? "text-emerald-400" : "text-rose-400"
                          )}
                        >
                          {p.resultadoValor >= 0 ? "+" : ""}
                          {Number(p.resultadoPercentual).toFixed(1)}%
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-xs">
                          {Number(p.percentualCarteira).toFixed(1)}%
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              setCotacaoTarget(p);
                              setNovoValorAtual(String(p.valorBrutoAtual));
                            }}
                            title="Atualizar valor de mercado (salva snapshot histórico)"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <div className="overflow-x-auto">
            {movimentacoes.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground border border-dashed border-white/10 rounded-xl">
                Nenhuma movimentação ou provento registrado ainda.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 uppercase tracking-wider text-muted-foreground">
                    <th className="text-left py-2.5 px-3">Data</th>
                    <th className="text-left py-2.5 px-3">Ativo</th>
                    <th className="text-left py-2.5 px-3">Tipo</th>
                    <th className="text-left py-2.5 px-3">Corretora</th>
                    <th className="text-right py-2.5 px-3">Qtd</th>
                    <th className="text-right py-2.5 px-3">Valor Total</th>
                  </tr>
                </thead>
                <tbody>
                  {movimentacoes.map((m) => (
                    <tr key={m.id} className="border-b border-white/5 last:border-0">
                      <td className="py-2.5 px-3">{fmtDate(m.data)}</td>
                      <td className="py-2.5 px-3 font-semibold">{m.codigo}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
                          {m.tipo}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        {m.contaInvestimentoNome}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {m.quantidade != null ? Number(m.quantidade).toLocaleString("pt-BR") : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                        {formatMoney(m.valorTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Modal Novo Ativo */}
      <Dialog open={ativoModalOpen} onOpenChange={setAtivoModalOpen}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cadastrar Ativo de Investimento</DialogTitle>
            <DialogDescription>
              Ações, FIIs, ETFs, BDRs, CDBs (% CDI e vencimento), LCI/LCA ou Tesouro.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Código / Ticker</Label>
                <Input
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  placeholder="Ex.: HGLG11, CDB-INTER"
                  className="bg-black/40 border-white/15"
                />
              </div>
              <div className="space-y-1">
                <Label>Classe</Label>
                <Select value={classe} onValueChange={(v) => v && setClasse(v as ClasseAtivo)}>
                  <SelectTrigger className="w-full bg-black/40 border-white/15">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/50 z-[100]">
                    {CLASSES_ATIVOS.map((cl) => (
                      <SelectItem key={cl} value={cl}>
                        {cl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Nome do Ativo</Label>
              <Input
                value={nomeAtivo}
                onChange={(e) => setNomeAtivo(e.target.value)}
                placeholder="Ex.: CSHG Logística / CDB Inter 110% CDI"
                className="bg-black/40 border-white/15"
              />
            </div>

            {isRendaFixa && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Emissor</Label>
                    <Input
                      value={emissor}
                      onChange={(e) => setEmissor(e.target.value)}
                      placeholder="Ex.: Banco Inter"
                      className="bg-black/40 border-white/15"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Liquidez</Label>
                    <Input
                      value={liquidez}
                      onChange={(e) => setLiquidez(e.target.value)}
                      placeholder="Ex.: Diária / No venc."
                      className="bg-black/40 border-white/15"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label>Indexador</Label>
                    <Input
                      value={indexador}
                      onChange={(e) => setIndexador(e.target.value)}
                      placeholder="CDI / IPCA"
                      className="bg-black/40 border-white/15"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Taxa (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={taxaContratada}
                      onChange={(e) => setTaxaContratada(e.target.value)}
                      placeholder="110"
                      className="bg-black/40 border-white/15"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Vencimento</Label>
                    <Input
                      type="date"
                      value={dataVencimento}
                      onChange={(e) => setDataVencimento(e.target.value)}
                      className="bg-black/40 border-white/15"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAtivoModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCriarAtivo}
              disabled={!codigo.trim() || !nomeAtivo.trim() || criarAtivo.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              Salvar Ativo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Registrar Movimentação / Provento */}
      <Dialog open={movModalOpen} onOpenChange={setMovModalOpen}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Movimentação / Provento</DialogTitle>
            <DialogDescription>
              Compras e aportes recalculam o preço médio; dividendos e JCP alimentam o total 12m sem
              alterar o PM.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Ativo</Label>
              <Select value={movAtivoId || null} onValueChange={(v) => setMovAtivoId(v ?? "")}>
                <SelectTrigger className="w-full bg-black/40 border-white/15">
                  <SelectValue placeholder="Escolha o ativo...">
                    {selectedAtivoMov
                      ? `${selectedAtivoMov.codigo} (${selectedAtivoMov.classe})`
                      : "Escolha o ativo..."}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="glass-panel border-border/50 max-h-64 z-[100]">
                  {ativos.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      {a.codigo} — {a.nome} ({a.classe})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Corretora / Conta de Investimento</Label>
              <Select value={movContaId || null} onValueChange={(v) => setMovContaId(v ?? "")}>
                <SelectTrigger className="w-full bg-black/40 border-white/15">
                  <SelectValue placeholder="Escolha a conta...">
                    {selectedContaMov ? selectedContaMov.nome : "Escolha a conta..."}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="glass-panel border-border/50 z-[100]">
                  {contasInvestimento.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Tipo</Label>
                <Select
                  value={movTipo}
                  onValueChange={(v) => v && setMovTipo(v as TipoMovimentacaoInvestimento)}
                >
                  <SelectTrigger className="w-full bg-black/40 border-white/15">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/50 z-[100]">
                    {TIPOS_MOV.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Data</Label>
                <Input
                  type="date"
                  value={movData}
                  onChange={(e) => setMovData(e.target.value)}
                  className="bg-black/40 border-white/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Quantidade (opcional p/ proventos)</Label>
                <Input
                  type="number"
                  step="0.0001"
                  value={movQtd}
                  onChange={(e) => setMovQtd(e.target.value)}
                  placeholder="Ex.: 100"
                  className="bg-black/40 border-white/15"
                />
              </div>
              <div className="space-y-1">
                <Label>Valor Total (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={movValorTotal}
                  onChange={(e) => setMovValorTotal(e.target.value)}
                  placeholder="Ex.: 1500.00"
                  className="bg-black/40 border-white/15"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleRegistrarMov}
              disabled={!movAtivoId || !movContaId || !movValorTotal || registrarMovimentacao.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Atualizar Cotação / Valor Atual */}
      <Dialog open={!!cotacaoTarget} onOpenChange={(o) => !o && setCotacaoTarget(null)}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Atualizar Valor Atual — {cotacaoTarget?.codigo}</DialogTitle>
            <DialogDescription>
              Salva um novo snapshot na data de hoje preservando o histórico de evolução patrimonial.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Valor Bruto Atual da Posição (R$)</Label>
            <Input
              type="number"
              step="0.01"
              value={novoValorAtual}
              onChange={(e) => setNovoValorAtual(e.target.value)}
              className="bg-black/40 border-white/15"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCotacaoTarget(null)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSalvarCotacao}
              disabled={!novoValorAtual || atualizarCotacao.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              Salvar Snapshot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
