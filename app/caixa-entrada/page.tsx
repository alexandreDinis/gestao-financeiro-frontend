"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  CheckCheck,
  CreditCard,
  FileUp,
  Inbox,
  Landmark,
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { api } from "@/lib/axios";
import { AppLayout } from "@/components/layout/AppLayout";
import { usePrivacy } from "@/hooks/use-privacy";
import { useAuth } from "@/hooks/use-auth";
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
import { ApiResponse, Categoria, Conta, TipoConta } from "@/types";
import {
  useCaixaEntradaList,
  useCaixaEntradaMutations,
  useCaixaEntradaResumo,
} from "@/features/caixa-entrada/hooks/use-caixa-entrada";
import {
  useConexoesList,
  useConexoesMutations,
} from "@/features/conexoes/hooks/use-conexoes";
import {
  AcaoStaging,
  AprovarItemPayload,
  ItemImportado,
  StatusItemImportado,
} from "@/features/caixa-entrada/types";

interface CartaoSimple {
  id: number;
  nomeCartao?: string;
  bandeira?: string;
  conta?: { id: number; nome: string };
}

interface RecorrenciaOption {
  id: number;
  descricao: string;
  valor: number;
  tipo: string;
  valorVariavel?: boolean;
  diaVencimento?: number;
}

interface ParcelaDividaOption {
  parcelaId: number;
  dividaDescricao: string;
  numeroParcela: number;
  valor: number;
  dataVencimento: string;
  tipoDivida: string;
}

interface RowDraft {
  acao: AcaoStaging;
  categoriaId: string;
  contaDestinoId: string;
  matchId: string;
  lembrarRegra: boolean;
  modoParcelamento: "PARCELADA" | "UNICA";
  mesFatura: string;
}

const ACAO_LABELS: Record<AcaoStaging, string> = {
  CATEGORIZAR: "Categorizar",
  TRANSFERENCIA: "Transferência / Aporte",
  CONCILIAR_FATURA: "Conciliar Fatura",
  CONCILIAR_DIVIDA: "Quitar Boleto / Dívida",
  CONCILIAR_RECORRENCIA: "Conciliar Conta Fixa",
  CONCILIAR_TRANSACAO: "Conciliar Lançamento",
  IGNORAR: "Ignorar",
};

export default function CaixaEntradaPage() {
  const { user } = useAuth();
  const { privacyMode } = usePrivacy();
  const tenantId = user?.tenantId || "unknown_tenant";

  const [statusFilter, setStatusFilter] = useState<StatusItemImportado>("PENDENTE");
  const [acaoFilter, setAcaoFilter] = useState<string>("ALL");
  const [origemFilter, setOrigemFilter] = useState<string>("ALL"); // ALL | ALL_CONTAS | ALL_CARTOES | CONTA:<id> | CARTAO:<id>
  const [direcaoFilter, setDirecaoFilter] = useState<"ALL" | "DEBITO" | "CREDITO">("ALL");
  const [busca, setBusca] = useState("");
  const [drafts, setDrafts] = useState<Record<number, RowDraft>>({});

  const filtroContaId = origemFilter.startsWith("CONTA:")
    ? Number(origemFilter.replace("CONTA:", ""))
    : undefined;
  const filtroCartaoId = origemFilter.startsWith("CARTAO:")
    ? Number(origemFilter.replace("CARTAO:", ""))
    : undefined;

  // Modal de Upload OFX/CSV
  const [uploadOpen, setUploadOpen] = useState(false);
  const [targetType, setTargetType] = useState<"CONTA" | "CARTAO">("CONTA");
  const [selectedContaId, setSelectedContaId] = useState<string>("");
  const [selectedCartaoId, setSelectedCartaoId] = useState<string>("");
  const [dataCorte, setDataCorte] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { data: resumo } = useCaixaEntradaResumo();
  const { data: listData, isLoading } = useCaixaEntradaList({
    status: statusFilter,
    acao: acaoFilter === "ALL" ? undefined : (acaoFilter as AcaoStaging),
    contaId: filtroContaId,
    cartaoId: filtroCartaoId,
    busca: busca.trim() || undefined,
  });

  const { importarArquivo, aprovar, aprovarLote, ignorar, reprocessarSugestoes } =
    useCaixaEntradaMutations();
  const { data: conexoes = [] } = useConexoesList();
  const { sincronizar: sincronizarConexao } = useConexoesMutations();
  const conexoesAtivas = conexoes.filter((c) => c.status === "ATIVA");

  const { data: contas = [] } = useQuery<Conta[]>({
    queryKey: ["contas", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return (data.data ?? []).filter((c) => c.ativa && c.tipo !== TipoConta.CARTAO_CREDITO);
    },
    enabled: !!user,
  });

  const { data: cartoes = [] } = useQuery<CartaoSimple[]>({
    queryKey: ["cartoes", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<any>>("/cartoes");
      const payload = data.data;
      return Array.isArray(payload) ? payload : payload?.content ?? [];
    },
    enabled: !!user,
  });

  const { data: categorias = [] } = useQuery<Categoria[]>({
    queryKey: ["categorias", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Categoria[]>>("/categorias");
      return data.data ?? [];
    },
    enabled: !!user,
  });

  const { data: recorrencias = [] } = useQuery<RecorrenciaOption[]>({
    queryKey: ["recorrencias-staging", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<any>>("/recorrencias", {
        params: { page: 0, size: 200 },
      });
      const payload = data.data;
      return Array.isArray(payload) ? payload : payload?.content ?? [];
    },
    enabled: !!user,
  });

  const { data: parcelasDividasPendentes = [] } = useQuery<ParcelaDividaOption[]>({
    queryKey: ["dividas-parcelas-staging", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<any>>("/dividas", {
        params: { page: 0, size: 200 },
      });
      const payload = data.data;
      const dividas: any[] = Array.isArray(payload)
        ? payload
        : payload?.dividas ?? payload?.content ?? [];
      const out: ParcelaDividaOption[] = [];
      for (const d of dividas) {
        for (const p of d.parcelas ?? []) {
          if (p.status === "PENDENTE") {
            out.push({
              parcelaId: p.id,
              dividaDescricao: d.descricao,
              numeroParcela: p.numeroParcela,
              valor: Number(p.valor) || 0,
              dataVencimento: p.dataVencimento,
              tipoDivida: d.tipo,
            });
          }
        }
      }
      return out.sort((a, b) => (a.dataVencimento || "").localeCompare(b.dataVencimento || ""));
    },
    enabled: !!user,
  });

  const rawItems = listData?.items ?? [];

  const items = useMemo(() => {
    return rawItems.filter((item) => {
      if (origemFilter === "ALL_CONTAS" && !item.contaOrigemId) return false;
      if (origemFilter === "ALL_CARTOES" && !item.cartaoOrigemId) return false;
      if (direcaoFilter === "DEBITO" && item.valorOriginal >= 0) return false;
      if (direcaoFilter === "CREDITO" && item.valorOriginal < 0) return false;
      return true;
    });
  }, [rawItems, origemFilter, direcaoFilter]);

  const hasExtraFilters =
    origemFilter !== "ALL" || direcaoFilter !== "ALL" || acaoFilter !== "ALL" || busca.trim() !== "";

  // Inicializa drafts a partir das sugestões vindas do backend
  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (!next[item.id]) {
          next[item.id] = {
            acao: item.acaoSugerida || "CATEGORIZAR",
            categoriaId: item.categoriaSugeridaId ? String(item.categoriaSugeridaId) : "",
            contaDestinoId: item.contaDestinoSugeridaId ? String(item.contaDestinoSugeridaId) : "",
            matchId: item.matchSugeridoId ? String(item.matchSugeridoId) : "",
            lembrarRegra: false,
            modoParcelamento: "PARCELADA",
            mesFatura: "",
          };
        }
      }
      return next;
    });
  }, [items]);

  const formatMoney = (val: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(Math.abs(val));

  const formatDateBr = (iso: string) => {
    try {
      return format(parseISO(iso), "dd/MM/yyyy", { locale: ptBR });
    } catch {
      return iso;
    }
  };

  const getDraft = (item: ItemImportado): RowDraft =>
    drafts[item.id] ?? {
      acao: item.acaoSugerida || "CATEGORIZAR",
      categoriaId: item.categoriaSugeridaId ? String(item.categoriaSugeridaId) : "",
      contaDestinoId: item.contaDestinoSugeridaId ? String(item.contaDestinoSugeridaId) : "",
      matchId: item.matchSugeridoId ? String(item.matchSugeridoId) : "",
      lembrarRegra: false,
      modoParcelamento: "PARCELADA",
      mesFatura: "",
    };

  const updateDraft = (itemId: number, patch: Partial<RowDraft>, item: ItemImportado) => {
    setDrafts((prev) => ({
      ...prev,
      [itemId]: { ...getDraft(item), ...patch },
    }));
  };

  const isItemReady = (item: ItemImportado) => {
    const d = getDraft(item);
    if (d.acao === "CATEGORIZAR") return Boolean(d.categoriaId);
    if (d.acao === "TRANSFERENCIA") return Boolean(d.contaDestinoId);
    if (
      d.acao === "CONCILIAR_FATURA" ||
      d.acao === "CONCILIAR_DIVIDA" ||
      d.acao === "CONCILIAR_RECORRENCIA" ||
      d.acao === "CONCILIAR_TRANSACAO"
    ) {
      return Boolean(d.matchId || item.matchSugeridoId);
    }
    return false;
  };

  const prontosNaTela = useMemo(
    () => items.filter((i) => i.status === "PENDENTE" && isItemReady(i)),
    [items, drafts]
  );

  const buildPayload = (item: ItemImportado): AprovarItemPayload => {
    const d = getDraft(item);
    const resolvedMatchId = d.matchId ? Number(d.matchId) : item.matchSugeridoId ?? undefined;
    return {
      acao: d.acao,
      categoriaId: d.categoriaId ? Number(d.categoriaId) : undefined,
      contaDestinoId: d.contaDestinoId ? Number(d.contaDestinoId) : undefined,
      matchId: resolvedMatchId,
      lembrarRegra: d.lembrarRegra,
      modoParcelamento: item.cartaoOrigemId && (item.totalParcelas ?? 0) > 1 ? d.modoParcelamento : undefined,
      mesFatura: d.mesFatura || undefined,
    };
  };

  const handleUploadSubmit = async () => {
    if (!selectedFile) return;
    await importarArquivo.mutateAsync({
      arquivo: selectedFile,
      contaId: targetType === "CONTA" && selectedContaId ? Number(selectedContaId) : undefined,
      cartaoId: targetType === "CARTAO" && selectedCartaoId ? Number(selectedCartaoId) : undefined,
      dataCorte: dataCorte || undefined,
    });
    setUploadOpen(false);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleApproveBatch = () => {
    if (prontosNaTela.length === 0) return;
    aprovarLote.mutate({
      itens: prontosNaTela.map((item) => ({
        itemId: item.id,
        dados: buildPayload(item),
      })),
    });
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Inbox className="h-7 w-7 text-primary shrink-0" />
              Caixa de Entrada
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Triagem obrigatória antes do Ledger: nada entra nos relatórios ou orçamento sem sua aprovação.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {conexoesAtivas.length > 0 && (
              <Button
                variant="outline"
                disabled={sincronizarConexao.isPending}
                onClick={async () => {
                  for (const c of conexoesAtivas) {
                    await sincronizarConexao.mutateAsync({ id: c.id });
                  }
                }}
                className="border-white/15 bg-white/5 hover:bg-white/10"
              >
                <RefreshCw
                  className={cn("h-4 w-4 mr-2", sincronizarConexao.isPending && "animate-spin")}
                />
                Sincronizar Bancos ({conexoesAtivas.length})
              </Button>
            )}
            {statusFilter === "PENDENTE" && (resumo?.pendentes ?? 0) > 0 && (
              <Button
                variant="outline"
                disabled={reprocessarSugestoes.isPending}
                onClick={() => {
                  setDrafts({});
                  reprocessarSugestoes.mutate();
                }}
                className="border-white/15 bg-white/5 hover:bg-white/10"
                title="Reavalia pendentes com regras, Cofrinhos/Poupança e lançamentos já existentes"
              >
                <RefreshCw
                  className={cn("h-4 w-4 mr-2", reprocessarSugestoes.isPending && "animate-spin")}
                />
                Reavaliar Sugestões
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setUploadOpen(true)}
              className="border-white/15 bg-white/5 hover:bg-white/10"
            >
              <FileUp className="h-4 w-4 mr-2" />
              Importar OFX / CSV
            </Button>
            {statusFilter === "PENDENTE" && prontosNaTela.length > 0 && (
              <Button
                onClick={handleApproveBatch}
                disabled={aprovarLote.isPending}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
              >
                <CheckCheck className="h-4 w-4 mr-2" />
                Aprovar Prontos ({prontosNaTela.length})
              </Button>
            )}
          </div>
        </div>

        {/* 4 KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="glass-panel rounded-2xl p-4 border border-border/50">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Pendentes
            </div>
            <div className="text-2xl font-extrabold mt-1.5">{resumo?.pendentes ?? 0}</div>
            <div className="text-xs text-muted-foreground mt-1">Aguardando revisão</div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-border/50">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Prontos (1 Clique)
            </div>
            <div className="text-2xl font-extrabold mt-1.5 text-emerald-400">
              {resumo?.prontosParaAprovacao ?? 0}
            </div>
            <div className="text-xs text-muted-foreground mt-1">Com regra ou match</div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-border/50">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Conciliações / Transf.
            </div>
            <div className="text-2xl font-extrabold mt-1.5 text-sky-400">
              {resumo?.conciliacoesETransferencias ?? 0}
            </div>
            <div className="text-xs text-muted-foreground mt-1">Zero duplicidade</div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-border/50">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Aprovados / Ignorados
            </div>
            <div className="text-2xl font-extrabold mt-1.5">
              {resumo?.aprovadosTotal ?? 0}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {resumo?.ignoradosTotal ?? 0}
              </span>
            </div>
            <div className="text-xs text-muted-foreground mt-1">Histórico auditado</div>
          </div>
        </div>

        {/* Filtros */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar descrição..."
                className="pl-9 bg-black/40 border-white/10"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => v && setStatusFilter(v as StatusItemImportado)}
            >
              <SelectTrigger className="w-[155px] bg-black/40 border-white/10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PENDENTE">Pendentes</SelectItem>
                <SelectItem value="APROVADO">Aprovados</SelectItem>
                <SelectItem value="CONCILIADO">Conciliados</SelectItem>
                <SelectItem value="IGNORADO">Ignorados</SelectItem>
              </SelectContent>
            </Select>

            <Select value={acaoFilter} onValueChange={(v) => setAcaoFilter(v ?? "ALL")}>
              <SelectTrigger className="w-[190px] bg-black/40 border-white/10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todas as ações</SelectItem>
                <SelectItem value="CATEGORIZAR">Compras / Receitas</SelectItem>
                <SelectItem value="TRANSFERENCIA">Transferências / Aportes</SelectItem>
                <SelectItem value="CONCILIAR_FATURA">Faturas de Cartão</SelectItem>
                <SelectItem value="CONCILIAR_DIVIDA">Boletos & Dívidas</SelectItem>
                <SelectItem value="CONCILIAR_RECORRENCIA">Contas Fixas</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={direcaoFilter}
              onValueChange={(v) => setDirecaoFilter((v as "ALL" | "DEBITO" | "CREDITO") ?? "ALL")}
            >
              <SelectTrigger className="w-[185px] bg-black/40 border-white/10">
                <SelectValue>
                  {direcaoFilter === "ALL"
                    ? "Débito e Crédito"
                    : direcaoFilter === "DEBITO"
                      ? "Somente Saídas (Débito)"
                      : "Somente Entradas (Crédito)"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Débito e Crédito</SelectItem>
                <SelectItem value="DEBITO">Somente Saídas (Débito)</SelectItem>
                <SelectItem value="CREDITO">Somente Entradas (Crédito)</SelectItem>
              </SelectContent>
            </Select>

            {hasExtraFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOrigemFilter("ALL");
                  setDirecaoFilter("ALL");
                  setAcaoFilter("ALL");
                  setBusca("");
                }}
                className="text-xs text-muted-foreground hover:text-white"
              >
                <X className="h-3.5 w-3.5 mr-1" />
                Limpar filtros
              </Button>
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 w-fit">
            <ShieldCheck className="h-3.5 w-3.5" />
            Idempotência anti-duplicidade ativa
          </span>
        </div>

        {/* Chips rápidos por Cartão / Conta (para finalizar 1 cartão ou conta por vez) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOrigemFilter("ALL")}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
              origemFilter === "ALL"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-black/40 text-muted-foreground border-white/10 hover:border-white/25 hover:text-white"
            )}
          >
            Todos ({items.length})
          </button>

          <button
            type="button"
            onClick={() => setOrigemFilter("ALL_CARTOES")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
              origemFilter === "ALL_CARTOES"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-black/40 text-muted-foreground border-white/10 hover:border-white/25 hover:text-white"
            )}
          >
            <CreditCard className="h-3.5 w-3.5" />
            Todos os Cartões
          </button>

          <button
            type="button"
            onClick={() => setOrigemFilter("ALL_CONTAS")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
              origemFilter === "ALL_CONTAS"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-black/40 text-muted-foreground border-white/10 hover:border-white/25 hover:text-white"
            )}
          >
            <Landmark className="h-3.5 w-3.5" />
            Contas (Débito / Pix)
          </button>

          {cartoes.map((c) => {
            const key = `CARTAO:${c.id}`;
            const label = c.conta?.nome || c.nomeCartao || c.bandeira || `Cartão #${c.id}`;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setOrigemFilter(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                  origemFilter === key
                    ? "bg-sky-500/20 text-sky-300 border-sky-400/50"
                    : "bg-black/40 text-muted-foreground border-white/10 hover:border-white/25 hover:text-white"
                )}
              >
                <CreditCard className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}

          {contas.map((c) => {
            const key = `CONTA:${c.id}`;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setOrigemFilter(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                  origemFilter === key
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/50"
                    : "bg-black/40 text-muted-foreground border-white/10 hover:border-white/25 hover:text-white"
                )}
              >
                <Landmark className="h-3.5 w-3.5" />
                {c.nome}
              </button>
            );
          })}
        </div>

        {/* Lista de Itens */}
        {isLoading ? (
          <div className="glass-panel rounded-2xl p-10 text-center text-sm text-muted-foreground">
            Carregando itens da Caixa de Entrada...
          </div>
        ) : items.length === 0 ? (
          <div className="glass-panel rounded-2xl p-12 text-center border border-border/50 space-y-3">
            <Inbox className="h-10 w-10 text-muted-foreground mx-auto opacity-60" />
            <h3 className="text-lg font-semibold">
              {statusFilter === "PENDENTE"
                ? "Caixa de Entrada zerada!"
                : "Nenhum item encontrado neste filtro"}
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Importe um extrato bancário ou fatura em <strong>OFX</strong> ou <strong>CSV</strong> para
              categorizar, ensinar regras e conciliar com seu Ledger sem duplicidades.
            </p>
            <Button
              onClick={() => setUploadOpen(true)}
              className="bg-primary text-primary-foreground hover:bg-primary/90 mt-2"
            >
              <FileUp className="h-4 w-4 mr-2" />
              Importar Extrato OFX / CSV
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const draft = getDraft(item);
              const isSaida = item.valorOriginal < 0;
              const isEstornoCartao = Boolean(item.cartaoOrigemId) && !isSaida;
              const isMatch = draft.acao !== "CATEGORIZAR";
              const categoriasDoTipo = categorias.filter((c) =>
                isSaida || isEstornoCartao ? c.tipo === "DESPESA" : c.tipo === "RECEITA"
              );
              const categoriasFiltradas = (
                categoriasDoTipo.length > 0 ? categoriasDoTipo : categorias
              )
                .slice()
                .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
              const selectedCat = categoriasFiltradas.find(
                (c) => String(c.id) === draft.categoriaId
              );
              const selectedContaDest = contas.find(
                (c) => String(c.id) === draft.contaDestinoId
              );

              return (
                <div
                  key={item.id}
                  className="glass-panel rounded-2xl p-4 border border-border/50 hover:border-white/20 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                >
                  {/* Descrição + Metadados + Justificativa */}
                  <div className="lg:col-span-5 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-foreground">
                        {item.descricaoOriginal}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-muted-foreground">
                        {item.provedor}
                      </span>
                      {item.origemSugestao === "ASSISTENTE_SETE" && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          Sugestão do Sete
                        </span>
                      )}
                      {item.parcelaAtual && item.totalParcelas && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
                          Parcela {item.parcelaAtual}/{item.totalParcelas}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                      <span>{formatDateBr(item.dataOriginal)}</span>
                      <span>•</span>
                      <span>
                        {item.cartaoOrigemNome
                          ? `Cartão: ${item.cartaoOrigemNome}`
                          : item.contaOrigemNome || "Conta"}
                      </span>
                      <span>•</span>
                      <span className="uppercase text-[10px] tracking-wide">
                        {item.tipoMovimento}
                      </span>
                    </div>

                    {item.justificativaSugestao && (
                      <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-sky-500/10 border border-sky-500/25 text-xs text-sky-200 flex items-center gap-1.5">
                        {item.origemSugestao === "REGRA_APRENDIDA" ? (
                          <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        )}
                        <span>{item.justificativaSugestao}</span>
                      </div>
                    )}
                  </div>

                  {/* Valor + Controles de Ação/Categoria */}
                  <div className="lg:col-span-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-base font-extrabold tabular-nums",
                          isMatch
                            ? "text-sky-400"
                            : isSaida
                            ? "text-rose-400"
                            : "text-emerald-400"
                        )}
                      >
                        {isSaida ? "- " : "+ "}
                        {formatMoney(item.valorOriginal)}
                      </span>

                      {item.status === "PENDENTE" && (
                        <Select
                          value={draft.acao}
                          onValueChange={(v) =>
                            v && updateDraft(item.id, { acao: v as AcaoStaging }, item)
                          }
                        >
                          <SelectTrigger className="h-8 w-[180px] text-xs bg-black/40 border-white/10">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="CATEGORIZAR">Categorizar</SelectItem>
                            {!item.cartaoOrigemId && (
                              <SelectItem value="TRANSFERENCIA">Transferência / Aporte</SelectItem>
                            )}
                            {!item.cartaoOrigemId && (
                              <SelectItem value="CONCILIAR_RECORRENCIA">Conciliar Conta Fixa</SelectItem>
                            )}
                            {!item.cartaoOrigemId && (
                              <SelectItem value="CONCILIAR_DIVIDA">Quitar Boleto / Dívida</SelectItem>
                            )}
                            {(item.matchSugeridoTipo === "TRANSACAO" ||
                              item.matchSugeridoTipo === "PARCELA_CARTAO") && (
                              <SelectItem value="CONCILIAR_TRANSACAO">
                                {item.matchSugeridoTipo === "PARCELA_CARTAO"
                                  ? "Conciliar Compra do Cartão"
                                  : "Conciliar Lançamento"}
                              </SelectItem>
                            )}
                            {item.matchSugeridoTipo === "FATURA_CARTAO" && (
                              <SelectItem value="CONCILIAR_FATURA">Conciliar Fatura</SelectItem>
                            )}
                            {isEstornoCartao && (
                              <SelectItem value="IGNORAR">Ignorar (ex.: Pagamento recebido)</SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    </div>

                    {item.status === "PENDENTE" ? (
                      <>
                        {draft.acao === "CATEGORIZAR" && isEstornoCartao && (
                          <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
                            <strong>Estorno / Crédito na fatura:</strong> abate do total a pagar e reduz o gasto na categoria de despesa escolhida (não entra como receita).
                          </div>
                        )}

                        {draft.acao === "CATEGORIZAR" && (
                          <Select
                            value={draft.categoriaId || null}
                            onValueChange={(v) =>
                              updateDraft(item.id, { categoriaId: v ?? "" }, item)
                            }
                          >
                            <SelectTrigger className="h-9 w-full text-xs bg-black/40 border-white/15">
                              <SelectValue placeholder="Escolha a categoria...">
                                {selectedCat
                                  ? selectedCat.categoriaPaiNome
                                    ? `${selectedCat.categoriaPaiNome} → ${selectedCat.nome}`
                                    : selectedCat.nome
                                  : "Escolha a categoria..."}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent className="glass-panel border-border/50 max-h-72 z-[100]">
                              {categoriasFiltradas.map((cat) => (
                                <SelectItem key={cat.id} value={String(cat.id)}>
                                  {cat.categoriaPaiNome
                                    ? `${cat.categoriaPaiNome} → ${cat.nome}`
                                    : cat.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}

                        {draft.acao === "CATEGORIZAR" &&
                          item.cartaoOrigemId &&
                          (item.totalParcelas ?? 0) > 1 &&
                          item.parcelaAtual && (
                            <div className="space-y-1.5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2">
                              <Select
                                value={draft.modoParcelamento}
                                onValueChange={(v) =>
                                  updateDraft(
                                    item.id,
                                    { modoParcelamento: (v as "PARCELADA" | "UNICA") ?? "PARCELADA" },
                                    item
                                  )
                                }
                              >
                                <SelectTrigger className="h-8 w-full text-xs bg-black/40 border-white/15">
                                  <SelectValue>
                                    {draft.modoParcelamento === "PARCELADA"
                                      ? `Registrar parcelas ${item.parcelaAtual}/${item.totalParcelas} até ${item.totalParcelas}/${item.totalParcelas}`
                                      : "Registrar só esta parcela (1x)"}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent className="glass-panel border-border/50 z-[100]">
                                  <SelectItem value="PARCELADA">
                                    {`Registrar parcelas ${item.parcelaAtual}/${item.totalParcelas} até ${item.totalParcelas}/${item.totalParcelas}`}
                                  </SelectItem>
                                  <SelectItem value="UNICA">Registrar só esta parcela (1x)</SelectItem>
                                </SelectContent>
                              </Select>
                              {draft.modoParcelamento === "PARCELADA" && (
                                <div className="flex items-center gap-2 text-[11px] text-amber-200/90">
                                  <span className="shrink-0">Esta parcela vence na fatura de:</span>
                                  <Input
                                    type="month"
                                    value={draft.mesFatura}
                                    onChange={(e) =>
                                      updateDraft(item.id, { mesFatura: e.target.value }, item)
                                    }
                                    className="h-7 text-xs bg-black/40 border-white/15 w-[150px]"
                                  />
                                  <span className="text-amber-200/60">(vazio = automático)</span>
                                </div>
                              )}
                              <div className="text-[11px] text-amber-200/70">
                                {item.totalParcelas! - item.parcelaAtual + 1} parcela(s) de{" "}
                                {formatMoney(item.valorOriginal)} entram nas faturas futuras.
                              </div>
                            </div>
                          )}

                        {draft.acao === "TRANSFERENCIA" && (
                          <div className="space-y-1.5">
                            <Select
                              value={draft.contaDestinoId || null}
                              onValueChange={(v) =>
                                updateDraft(item.id, { contaDestinoId: v ?? "" }, item)
                              }
                            >
                              <SelectTrigger className="h-9 w-full text-xs bg-black/40 border-white/15">
                                <SelectValue placeholder="Escolha a conta Poupança / Cofrinho / Destino...">
                                  {selectedContaDest
                                    ? `${selectedContaDest.nome} (${selectedContaDest.tipo})`
                                    : "Escolha a conta Poupança / Cofrinho / Destino..."}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent className="glass-panel border-border/50 max-h-72 z-[100]">
                                {contas
                                  .filter((c) => c.id !== item.contaOrigemId)
                                  .map((c) => (
                                    <SelectItem key={c.id} value={String(c.id)}>
                                      {c.nome} ({c.tipo})
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                            <div className="text-[11px] px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-300">
                              {isSaida ? (
                                <>
                                  <strong>{item.contaOrigemNome || "Conta"}</strong> →{" "}
                                  <strong>{selectedContaDest?.nome || "Conta destino"}</strong> ·{" "}
                                  <span className="text-sky-200/80">não conta como gasto</span>
                                </>
                              ) : (
                                <>
                                  <strong>{selectedContaDest?.nome || "Conta origem"}</strong> →{" "}
                                  <strong>{item.contaOrigemNome || "Conta"}</strong> ·{" "}
                                  <span className="text-sky-200/80">não conta como ganho</span>
                                </>
                              )}
                            </div>
                          </div>
                        )}

                        {draft.acao === "CONCILIAR_RECORRENCIA" && (() => {
                          const recsFiltradas = recorrencias.filter((r) =>
                            isSaida ? r.tipo === "DESPESA" : r.tipo === "RECEITA"
                          );
                          const selectedRec = recsFiltradas.find(
                            (r) => String(r.id) === draft.matchId
                          );
                          return (
                            <div className="space-y-1.5">
                              <Select
                                value={draft.matchId || null}
                                onValueChange={(v) =>
                                  updateDraft(item.id, { matchId: v ?? "" }, item)
                                }
                              >
                                <SelectTrigger className="h-9 w-full text-xs bg-black/40 border-white/15">
                                  <SelectValue placeholder="Escolha a conta fixa / assinatura...">
                                    {selectedRec
                                      ? `${selectedRec.descricao} (${selectedRec.valorVariavel ? "est. " : ""}${formatMoney(selectedRec.valor)})`
                                      : "Escolha a conta fixa / assinatura..."}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent className="glass-panel border-border/50 max-h-72 z-[100]">
                                  {recsFiltradas.map((r) => (
                                    <SelectItem key={r.id} value={String(r.id)}>
                                      {r.descricao} ({r.valorVariavel ? "est. " : ""}
                                      {formatMoney(r.valor)})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <div className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                                Dá baixa na conta fixa pelo valor real do extrato ({formatMoney(item.valorOriginal)}) sem duplicar.
                              </div>
                            </div>
                          );
                        })()}

                        {draft.acao === "CONCILIAR_DIVIDA" && (() => {
                          const parcelasFiltradas = parcelasDividasPendentes.filter((p) =>
                            isSaida ? p.tipoDivida === "A_PAGAR" : p.tipoDivida === "A_RECEBER"
                          );
                          const selectedParc = parcelasFiltradas.find(
                            (p) => String(p.parcelaId) === draft.matchId
                          );
                          return (
                            <div className="space-y-1.5">
                              <Select
                                value={draft.matchId || null}
                                onValueChange={(v) =>
                                  updateDraft(item.id, { matchId: v ?? "" }, item)
                                }
                              >
                                <SelectTrigger className="h-9 w-full text-xs bg-black/40 border-white/15">
                                  <SelectValue placeholder="Escolha a parcela de boleto / dívida...">
                                    {selectedParc
                                      ? `${selectedParc.dividaDescricao} · Parc. ${selectedParc.numeroParcela} (${formatMoney(selectedParc.valor)})`
                                      : "Escolha a parcela de boleto / dívida..."}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent className="glass-panel border-border/50 max-h-72 z-[100]">
                                  {parcelasFiltradas.map((p) => (
                                    <SelectItem key={p.parcelaId} value={String(p.parcelaId)}>
                                      {p.dividaDescricao} · Parc. {p.numeroParcela} (
                                      {formatMoney(p.valor)} · venc. {formatDateBr(p.dataVencimento)})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <div className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                                Quita a parcela em Boletos & Dívidas pelo valor real ({formatMoney(item.valorOriginal)}).
                              </div>
                            </div>
                          );
                        })()}

                        {(draft.acao === "CATEGORIZAR" || draft.acao === "TRANSFERENCIA") && (
                          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={draft.lembrarRegra}
                              onChange={(e) =>
                                updateDraft(item.id, { lembrarRegra: e.target.checked }, item)
                              }
                              className="rounded border-white/20 bg-black/50"
                            />
                            Lembrar regra para próximos (apenas sugestão)
                          </label>
                        )}
                      </>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Status: <strong className="text-foreground">{item.status}</strong>
                        {item.categoriaNome ? ` · ${item.categoriaNome}` : ""}
                      </div>
                    )}
                  </div>

                  {/* Ações */}
                  <div className="lg:col-span-3 flex items-center justify-end gap-2">
                    {item.status === "PENDENTE" ? (
                      <>
                        <Button
                          size="sm"
                          disabled={!isItemReady(item) || aprovar.isPending}
                          onClick={() =>
                            aprovar.mutate({ itemId: item.id, payload: buildPayload(item) })
                          }
                          className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 flex-1 lg:flex-initial"
                        >
                          <Check className="h-4 w-4 mr-1.5" />
                          {isMatch ? "Confirmar 1-Clique" : "Aprovar"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={ignorar.isPending}
                          onClick={() => ignorar.mutate(item.id)}
                          className="border-white/10 bg-white/5 hover:bg-rose-500/15 hover:text-rose-300"
                          title="Ignorar (bloqueia reimportação futura)"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <span className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-muted-foreground">
                        {ACAO_LABELS[item.acaoSugerida] || item.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Importação OFX / CSV */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Importar Extrato OFX ou CSV</DialogTitle>
            <DialogDescription>
              Os lançamentos caem primeiro na Caixa de Entrada com proteção anti-duplicidade.
              Reimportar o mesmo arquivo gera 0 duplicados.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={targetType === "CONTA" ? "default" : "outline"}
                className={
                  targetType === "CONTA"
                    ? "bg-primary text-primary-foreground"
                    : "border-white/10 bg-white/5"
                }
                onClick={() => setTargetType("CONTA")}
              >
                Conta Bancária
              </Button>
              <Button
                type="button"
                variant={targetType === "CARTAO" ? "default" : "outline"}
                className={
                  targetType === "CARTAO"
                    ? "bg-primary text-primary-foreground"
                    : "border-white/10 bg-white/5"
                }
                onClick={() => setTargetType("CARTAO")}
              >
                Cartão de Crédito
              </Button>
            </div>

            {targetType === "CONTA" ? (
              <div className="space-y-1.5">
                <Label>Conta de Destino</Label>
                <Select value={selectedContaId || null} onValueChange={(v) => setSelectedContaId(v ?? "")}>
                  <SelectTrigger className="w-full bg-black/40 border-white/15">
                    <SelectValue placeholder="Selecione a conta..." />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/50 z-[100]">
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nome} ({c.tipo})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Cartão de Crédito</Label>
                <Select value={selectedCartaoId || null} onValueChange={(v) => setSelectedCartaoId(v ?? "")}>
                  <SelectTrigger className="w-full bg-black/40 border-white/15">
                    <SelectValue placeholder="Selecione o cartão..." />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/50 z-[100]">
                    {cartoes.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nomeCartao || c.conta?.nome || c.bandeira || `Cartão #${c.id}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Data de Corte (opcional)</Label>
              <Input
                type="date"
                value={dataCorte}
                onChange={(e) => setDataCorte(e.target.value)}
                className="bg-black/40 border-white/10"
              />
              <p className="text-[11px] text-muted-foreground">
                Ignora automaticamente lançamentos anteriores a esta data para preservar meses já fechados.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Arquivo (.ofx ou .csv)</Label>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".ofx,.csv,.txt"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="bg-black/40 border-white/10 cursor-pointer"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleUploadSubmit}
              disabled={
                !selectedFile ||
                (targetType === "CONTA" ? !selectedContaId : !selectedCartaoId) ||
                importarArquivo.isPending
              }
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              {importarArquivo.isPending ? "Importando..." : "Enviar para Caixa de Entrada"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
