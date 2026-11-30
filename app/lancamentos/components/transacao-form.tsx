"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import { NumericFormat } from "react-number-format";
import { useCreateTransacao, useCreateTransacaoRecorrente, useUpdateTransacao, useUltimaTransacao } from "@/hooks/use-transacoes";
import { useUpdateRecorrencia } from "@/hooks/use-recorrencias";
import { useCartoesQuery } from "@/features/cartoes/hooks/use-cartoes-query";
import { useCompraCartaoMutation, useAtualizarCompraCartaoMutation } from "@/features/cartoes/hooks/use-cartoes-mutation";
import { useCriarDividaMutation } from "@/features/dividas/hooks/use-dividas-mutation";
import { DividaRequest, ModalidadeDivida } from "@/features/dividas/types";
import { usePessoasQuery } from "@/features/pessoas/hooks/use-pessoas-query";
import { PessoaFormDialog } from "@/features/pessoas/components/pessoa-form-dialog";
import { useAtualizarConciliacaoMutation } from "./conciliacao-contas-bar";
import { format, addMonths, parseISO } from "date-fns";

import { TipoTransacao, TipoConta, Conta, Categoria, ApiResponse, TipoCategoria } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ArrowDownRight, ArrowUpRight, ArrowLeftRight, CalendarIcon, Repeat, Check, ChevronsUpDown, CreditCard, Search, Plus, History, Save, LogOut, MapPin, Sparkles, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState, useEffect, useRef } from "react";
import { CategoriaFormDialog } from "../../categorias/components/categoria-form-dialog";

// 1. Zod Validation Schema
const transacaoSchema = z.object({
  descricao: z.string().min(3, "Descrição deve ter no mínimo 3 caracteres"),
  valor: z.number().positive("O valor deve ser maior que zero"),
  data: z.string().nonempty("Data é obrigatória"),
  dataVencimento: z.string().optional().nullable(),
  tipo: z.nativeEnum(TipoTransacao),
  tipoDespesa: z.enum(["FIXA", "VARIAVEL"]).optional().nullable(),
  categoriaId: z.number().optional().nullable(),
  contaOrigemId: z.number().optional().nullable(),
  contaDestinoId: z.number().optional().nullable(),
  observacao: z.string().optional().nullable(),
  
  // Recurrence fields
  isRecorrente: z.boolean().optional(),
  periodicidade: z.enum(["DIARIA", "SEMANAL", "QUINZENAL", "MENSAL", "ANUAL"]).optional().nullable(),
  dataFim: z.string().optional().nullable(),
  valorVariavel: z.boolean().optional(),
  
  // Credit Card fields
  parcelas: z.number().min(1).optional().nullable(),

  // Installment (non-card) fields
  isParcelado: z.boolean().optional(),
  numParcelas: z.coerce.number().min(2, "Mínimo 2 parcelas").max(360, "Máximo 360 parcelas").optional().nullable(),
  pessoaId: z.number().optional().nullable(),

  // Status
  isPago: z.boolean(),
}).superRefine((data, ctx) => {
  if (data.tipo === TipoTransacao.TRANSFERENCIA && !data.contaDestinoId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Conta de destino é obrigatória para transferências",
      path: ["contaDestinoId"],
    });
  }
  if (data.tipo !== TipoTransacao.TRANSFERENCIA && !data.categoriaId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Categoria é obrigatória para receitas/despesas",
      path: ["categoriaId"],
    });
  }
  if (data.isRecorrente && !data.periodicidade) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Periodicidade é obrigatória para transações recorrentes",
      path: ["periodicidade"],
    });
  }
});

type TransacaoFormValues = z.infer<typeof transacaoSchema>;

const AUTO_CAT_RULES: { keys: string[]; catHints: string[]; tipo?: TipoTransacao }[] = [
  { keys: ["ifood", "rappi", "delivery", "uber eats"], catHints: ["ifood", "delivery", "alimenta"], tipo: TipoTransacao.DESPESA },
  { keys: ["mercado", "supermercado", "assai", "assaí", "padaria", "feira", "açougue", "hortifruti"], catHints: ["alimenta", "mercado"], tipo: TipoTransacao.DESPESA },
  { keys: ["uber", "99", "posto", "gasolina", "combustivel", "estacionamento", "pedagio", "ipva"], catHints: ["transport", "carro", "veic"], tipo: TipoTransacao.DESPESA },
  { keys: ["aluguel", "luz", "energia", "agua", "água", "internet", "condominio", "faxina"], catHints: ["moradia", "casa"], tipo: TipoTransacao.DESPESA },
  { keys: ["restaurante", "bar", "cinema", "lazer", "show", "viagem"], catHints: ["lazer", "alimenta"], tipo: TipoTransacao.DESPESA },
  { keys: ["farmacia", "farmácia", "medico", "médico", "dentista", "exame", "saude", "saúde"], catHints: ["saude", "saúde"], tipo: TipoTransacao.DESPESA },
  { keys: ["fiap", "curso", "faculdade", "livro", "udemy", "escola"], catHints: ["educa"], tipo: TipoTransacao.DESPESA },
  { keys: ["dividendo", "jcp", "rendimento", "provento"], catHints: ["dividendo", "invest", "rendimento"], tipo: TipoTransacao.RECEITA },
  { keys: ["salario", "salário", "freela", "pagamento recebido"], catHints: ["salario", "salário", "renda"], tipo: TipoTransacao.RECEITA },
];

const MODALIDADES_DIVIDA_OPTS: { id: ModalidadeDivida; label: string }[] = [
  { id: "FINANCIAMENTO", label: "Financiamento" },
  { id: "BOLETO", label: "Boleto" },
  { id: "CARNE", label: "Carnê" },
  { id: "EMPRESTIMO", label: "Empréstimo" },
  { id: "SALDO_ABERTO", label: "Saldo Aberto" },
  { id: "OUTROS", label: "Outros" },
];

export function TransacaoForm({
  onSuccess,
  initialData,
  defaultContaId,
}: {
  onSuccess: () => void;
  initialData?: any;
  defaultContaId?: number;
}) {
  const closeAfterSaveRef = useRef(true);
  const manualCatPickedRef = useRef(false);
  const conciliarMutation = useAtualizarConciliacaoMutation();
  const [sessionCount, setSessionCount] = useState(0);
  const [marcarCheckpoint, setMarcarCheckpoint] = useState(false);
  const [autoSuggestedCat, setAutoSuggestedCat] = useState(false);
  const [obsOpen, setObsOpen] = useState(Boolean(initialData?.observacao));
  const [modalidadeDivida, setModalidadeDivida] = useState<ModalidadeDivida>("FINANCIAMENTO");
  const [credorDivida, setCredorDivida] = useState("");
  const [refMensalSaldoAberto, setRefMensalSaldoAberto] = useState<number>(0);
  const [valorParcelaSim, setValorParcelaSim] = useState<number>(0);
  const lastEditedSimRef = useRef<"total" | "parcela">("total");
  const createMutation = useCreateTransacao();
  const updateMutation = useUpdateTransacao();
  const updateRecorrenteMutation = useUpdateRecorrencia();
  const createRecorrenteMutation = useCreateTransacaoRecorrente();
  const compraCartaoMutation = useCompraCartaoMutation();
  const atualizarCompraCartaoMutation = useAtualizarCompraCartaoMutation();
  const criarDividaMutation = useCriarDividaMutation();
  const { data: fetchPessoas } = usePessoasQuery();
  const pessoas = fetchPessoas || [];

  // 2. Fetch dependencies (Contas & Categorias)
  const { data: fetchContas } = useQuery({
    queryKey: ["contas"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return data.data;
    }
  });

  const { data: fetchCategorias } = useQuery({
    queryKey: ["categorias"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Categoria[]>>("/categorias");
      return data.data;
    }
  });

  const { data: fetchCartoes } = useCartoesQuery();

  const contas = Array.isArray(fetchContas) ? fetchContas : [];
  const categorias = Array.isArray(fetchCategorias) ? fetchCategorias : [];
  const cartoes = Array.isArray(fetchCartoes) ? fetchCartoes : [];

  // 3. React Hook Form
  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TransacaoFormValues>({
    resolver: zodResolver(transacaoSchema) as any,
    defaultValues: initialData ? {
      descricao: initialData.descricao || "",
      valor: initialData.valor || 0,
      tipo: (initialData.tipo === TipoTransacao.RECEITA || initialData.tipo === "RECEITA" ? TipoTransacao.RECEITA : 
             initialData.tipo === TipoTransacao.TRANSFERENCIA || initialData.tipo === "TRANSFERENCIA" ? TipoTransacao.TRANSFERENCIA : 
             TipoTransacao.DESPESA) as TipoTransacao,
      data: initialData.data || initialData.dataInicio || initialData.dataReferencia || new Date().toISOString().split("T")[0],
      dataVencimento: initialData.dataVencimento || null,
      isRecorrente: initialData.isRecorrente || !!initialData.recorrenciaId || !!initialData.periodicidade || false,
      periodicidade: initialData.periodicidade || null,
      categoriaId: initialData.categoriaId || initialData.categoria?.id || null,
      contaOrigemId: initialData.contaId || initialData.conta?.id || null,
      contaDestinoId: initialData.contaDestinoId || initialData.contaDestino?.id || null,
      observacao: initialData.observacao || null,
      dataFim: initialData.dataFim || null,
      valorVariavel: initialData.valorVariavel || false,
      parcelas: initialData.parcelas || 1,
      isParcelado: initialData.isParcelado || false,
      numParcelas: initialData.numParcelas || null,
      pessoaId: initialData.pessoaId || initialData.pessoa?.id || null,
      isPago: initialData.status === "PAGO",
    } : {
      tipo: TipoTransacao.DESPESA,
      data: new Date().toISOString().split("T")[0],
      descricao: "",
      valor: 0,
      dataVencimento: null,
      tipoDespesa: null,
      categoriaId: null,
      contaOrigemId: defaultContaId || null,
      contaDestinoId: null,
      observacao: null,
      isRecorrente: false,
      periodicidade: null,
      dataFim: null,
      valorVariavel: false,
      parcelas: 1,
      isParcelado: false,
      numParcelas: null,
      pessoaId: null,
      isPago: true,
    },
  });

  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const [openOrigem, setOpenOrigem] = useState(false);
  const [openDestino, setOpenDestino] = useState(false);
  const [openCategoria, setOpenCategoria] = useState(false);
  const [openNewCategoryDialog, setOpenNewCategoryDialog] = useState(false);

  const [searchOrigem, setSearchOrigem] = useState("");
  const [searchDestino, setSearchDestino] = useState("");
  const [searchCategoria, setSearchCategoria] = useState("");

  const [showPreview, setShowPreview] = useState(false);
  const [manualParcelas, setManualParcelas] = useState<{ id: number, valor: number, vencimento: string }[]>([]);
  const [somaParcelas, setSomaParcelas] = useState(0);

  const [inlinePessoaOpen, setInlinePessoaOpen] = useState(false);
  const onPessoaCriada = (novaPessoaId?: number) => {
    if (novaPessoaId) setValue("pessoaId", novaPessoaId);
  };

  const tipoSelecionado = watch("tipo");
  const contaOrigemSelecionada = watch("contaOrigemId");
  const { data: ultimaTransacao } = useUltimaTransacao({
    contaId: contaOrigemSelecionada || undefined,
    tipo: tipoSelecionado as any
  });
  const watchDescricao = watch("descricao");
  const watchValor = watch("valor");
  const watchData = watch("data");
  const isRecorrente = watch("isRecorrente");
  const isParcelado = watch("isParcelado");
  const numParcelasCount = watch("numParcelas");
  
  const isTransferencia = tipoSelecionado === TipoTransacao.TRANSFERENCIA;
  const isDespesa = tipoSelecionado === TipoTransacao.DESPESA;
  const isCartao = cartoes.some(c => c.contaId === contaOrigemSelecionada);
  const contaSelecionadaObj = contas.find(c => c.id === contaOrigemSelecionada);

  // Auto-sugestão de categoria pela descrição (apenas em criação e se o usuário não escolheu manualmente)
  useEffect(() => {
    if (initialData?.id || manualCatPickedRef.current || isTransferencia) return;
    const q = (watchDescricao || "").toLowerCase().trim();
    if (q.length < 3) {
      setAutoSuggestedCat(false);
      return;
    }
    const rule = AUTO_CAT_RULES.find((r) => r.keys.some((k) => q.includes(k)));
    if (!rule) return;
    if (rule.tipo && rule.tipo !== tipoSelecionado) {
      setValue("tipo", rule.tipo);
    }
    const targetTipoCat = (rule.tipo || tipoSelecionado) === TipoTransacao.RECEITA ? "RECEITA" : "DESPESA";
    const matchedCat = categorias.find(
      (c) =>
        c.tipo === targetTipoCat &&
        rule.catHints.some((hint) => c.nome.toLowerCase().includes(hint))
    );
    if (matchedCat) {
      setValue("categoriaId", matchedCat.id);
      setAutoSuggestedCat(true);
    }
  }, [watchDescricao, categorias, initialData?.id, isTransferencia, setValue, tipoSelecionado]);

  // Sincronização bidirecional Valor Total <-> Valor da Parcela em Parcelado/Financiamento
  useEffect(() => {
    if (!isParcelado || isCartao || modalidadeDivida === "SALDO_ABERTO") return;
    const qtd = Number(numParcelasCount) || 0;
    if (qtd < 2) return;
    if (lastEditedSimRef.current === "total") {
      const calc = watchValor > 0 ? Math.round((watchValor / qtd) * 100) / 100 : 0;
      setValorParcelaSim(calc);
    } else if (valorParcelaSim > 0) {
      const calcTotal = Math.round(valorParcelaSim * qtd * 100) / 100;
      if (calcTotal !== watchValor) {
        setValue("valor", calcTotal);
      }
    }
  }, [watchValor, numParcelasCount, isParcelado, isCartao, modalidadeDivida]);

  const shiftDate = (deltaDays: number) => {
    const base = watchData || new Date().toISOString().split("T")[0];
    const dt = new Date(base + "T12:00:00");
    dt.setDate(dt.getDate() + deltaDays);
    setValue("data", dt.toISOString().split("T")[0]);
  };

  const setQuickDate = (offsetFromToday: number) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + offsetFromToday);
    setValue("data", dt.toISOString().split("T")[0]);
  };

  // Unified "Modalidade" logic
  const modalidade = isRecorrente ? "RECORRENTE" : isParcelado ? "PARCELADO" : "UNICO";

  const setModalidade = (val: "UNICO" | "RECORRENTE" | "PARCELADO") => {
    if (val === "RECORRENTE") {
      setValue("isRecorrente", true);
      setValue("isParcelado", false);
      setValue("tipoDespesa", "FIXA");
      if (!watch("periodicidade")) setValue("periodicidade", "MENSAL");
    } else if (val === "PARCELADO") {
      setValue("isRecorrente", false);
      setValue("isParcelado", true);
      setValue("tipoDespesa", "VARIAVEL");
    } else {
      setValue("isRecorrente", false);
      setValue("isParcelado", false);
      setValue("tipoDespesa", "VARIAVEL");
    }
  };

  // Calculate installments preview
  useEffect(() => {
    if (isParcelado && !isRecorrente && !isCartao && watchValor > 0 && numParcelasCount && numParcelasCount >= 2 && watchData) {
      const baseValue = parseFloat((watchValor / numParcelasCount).toFixed(2));
      const newParcelas = [];
      let currentSum = 0;
      const startDate = new Date(watchData + "T12:00:00");

      for (let i = 0; i < numParcelasCount; i++) {
        const val = i === numParcelasCount - 1 
          ? parseFloat((watchValor - currentSum).toFixed(2))
          : baseValue;
        currentSum += val;
        const nextDate = addMonths(startDate, i);
        newParcelas.push({ id: i + 1, valor: val, vencimento: format(nextDate, "yyyy-MM-dd") });
      }
      
      setManualParcelas(newParcelas);
      setSomaParcelas(parseFloat(currentSum.toFixed(2)));
      setShowPreview(true);
    } else {
      setShowPreview(false);
    }
  }, [watchValor, watchData, isParcelado, numParcelasCount, isRecorrente, isCartao]);

  // 4. Submit Handler
  const onSubmit = async (data: TransacaoFormValues) => {
    try {
      const cartaoCorrespondente = cartoes.find(c => c.contaId === data.contaOrigemId);

      if (data.isRecorrente) {
        const diaDoMes = new Date(data.data + "T12:00:00Z").getDate();
        const payload = {
          descricao: data.descricao,
          valor: data.valor,
          tipo: data.tipo,
          periodicidade: data.periodicidade || undefined,
          dataInicio: data.data,
          dataFim: data.dataFim || undefined,
          diaVencimento: data.periodicidade === "MENSAL" || data.periodicidade === "ANUAL" ? diaDoMes : undefined,
          categoriaId: isTransferencia ? undefined : (data.categoriaId || undefined),
          contaId: data.contaOrigemId,
          valorVariavel: data.valorVariavel,
        };

        if (initialData?.id) {
          await updateRecorrenteMutation.mutateAsync({ id: initialData.id, data: payload as any });
        } else {
          await createRecorrenteMutation.mutateAsync(payload);
        }
      } else if (cartaoCorrespondente && isDespesa) {
        const compraPayload = {
           cartaoId: cartaoCorrespondente.id,
           categoriaId: data.categoriaId!,
           descricao: data.descricao,
           valor: data.valor,
           parcelas: data.parcelas || 1,
           data: data.data,
        };
        const transacaoIdEdicao = initialData?.transacaoId || initialData?.id;
        if (transacaoIdEdicao) {
          // Edição: atualiza a MESMA compra (redistribui parcelas) em vez de criar outra
          await atualizarCompraCartaoMutation.mutateAsync({ transacaoId: transacaoIdEdicao, request: compraPayload });
        } else {
          await compraCartaoMutation.mutateAsync(compraPayload);
        }
      } else if (data.isParcelado && (modalidadeDivida === "SALDO_ABERTO" || (data.numParcelas && data.numParcelas >= 2))) {
        const isUsaPessoa = modalidadeDivida === "EMPRESTIMO" || modalidadeDivida === "SALDO_ABERTO";
        const diaVenc = data.data ? new Date(data.data + "T12:00:00").getDate() : undefined;
        const dividaPayload: DividaRequest = {
          pessoaId: isUsaPessoa ? (data.pessoaId || undefined) : undefined,
          credor: !isUsaPessoa && credorDivida.trim() ? credorDivida.trim() : undefined,
          modalidade: modalidadeDivida,
          categoriaId: data.categoriaId || undefined,
          descricao: data.descricao,
          tipo: data.tipo === TipoTransacao.RECEITA ? 'A_RECEBER' : 'A_PAGAR',
          valorTotal: data.valor,
          dataInicio: data.data,
          parcelas: modalidadeDivida === "SALDO_ABERTO" ? 1 : (data.numParcelas || 2),
          valorParcelaRecorrente: modalidadeDivida === "SALDO_ABERTO" && refMensalSaldoAberto > 0 ? refMensalSaldoAberto : undefined,
          diaVencimento: modalidadeDivida === "SALDO_ABERTO" ? diaVenc : undefined,
          observacao: data.observacao || undefined,
        };
        await criarDividaMutation.mutateAsync(dividaPayload);
      } else {
        const payload = {
          ...data,
          tipoDespesa: isDespesa ? (data.tipoDespesa || undefined) : undefined,
          categoriaId: isTransferencia ? undefined : (data.categoriaId || undefined),
          contaDestinoId: isTransferencia ? (data.contaDestinoId || undefined) : undefined,
          observacao: data.observacao || undefined,
          dataVencimento: data.dataVencimento || undefined,
          status: data.isPago ? "PAGO" : "PENDENTE",
        };

        if (initialData?.transacaoId || initialData?.id) {
          const id = initialData.transacaoId || initialData.id;
          await updateMutation.mutateAsync({ id, data: payload as any });
        } else {
          await createMutation.mutateAsync(payload as any);
        }
      }

      // Se o usuário marcou "Atualizar ponto Onde eu parei", salva o checkpoint da conta
      if (marcarCheckpoint && data.contaOrigemId) {
        const fmtVal = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(data.valor);
        await conciliarMutation.mutateAsync({
          contaId: data.contaOrigemId,
          dataUltimaConciliacao: data.data,
          notaUltimaConciliacao: `Último: ${data.descricao} (${fmtVal})`,
        });
      }

      if (closeAfterSaveRef.current) {
        reset();
        onSuccess();
      } else {
        // Fluxo contínuo "Salvar e Próximo": mantém Conta, Data e Tipo; limpa apenas Descrição e Valor
        setSessionCount((c) => c + 1);
        setValue("descricao", "");
        setValue("valor", 0);
        setValue("observacao", "");
        setMarcarCheckpoint(false);
        setAutoSuggestedCat(false);
        manualCatPickedRef.current = false;
        setValorParcelaSim(0);
        setTimeout(() => {
          document.getElementById("descricao")?.focus();
        }, 50);
      }
    } catch (e) {
      console.error("Form error:", e);
    }
  };

  const isSaving = isSubmitting || createMutation.isPending || createRecorrenteMutation.isPending || compraCartaoMutation.isPending || atualizarCompraCartaoMutation.isPending || criarDividaMutation.isPending;

  if (!isMounted) return null;

  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 mt-4">
      
      {/* Context Banner: Conta selecionada + Contador da Sessão */}
      {!initialData?.id && (contaSelecionadaObj || sessionCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-sky-400/15 border border-sky-400/35 text-xs text-sky-100">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin size={14} className="text-sky-300 shrink-0" />
            {contaSelecionadaObj ? (
              <span className="truncate">
                Conta ativa: <strong className="text-white">{contaSelecionadaObj.nome}</strong>
                {contaSelecionadaObj.dataUltimaConciliacao
                  ? ` · Conferido até ${contaSelecionadaObj.dataUltimaConciliacao.split("-").reverse().join("/")}`
                  : ""}
              </span>
            ) : (
              <span>Modo lançamento contínuo ativo</span>
            )}
          </div>
          {sessionCount > 0 && (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 shrink-0">
              ✓ {sessionCount} {sessionCount === 1 ? "lançado" : "lançados"} nesta sessão
            </span>
          )}
        </div>
      )}

      {/* Type Selector — pílula horizontal compacta */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/45 border border-white/10">
         {[TipoTransacao.DESPESA, TipoTransacao.RECEITA, TipoTransacao.TRANSFERENCIA].map((t) => (
           <label 
             key={t}
             className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg border cursor-pointer transition-all text-xs font-bold ${
               tipoSelecionado === t 
                 ? t === TipoTransacao.DESPESA
                   ? 'bg-rose-500/15 border-rose-400/45 text-rose-300' 
                   : t === TipoTransacao.RECEITA
                   ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                   : 'bg-sky-500/15 border-sky-400/45 text-sky-300'
                 : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-white/[0.04]'
             }`}
           >
             <input type="radio" value={t} {...register("tipo")} className="sr-only" />
             {t === TipoTransacao.DESPESA && <ArrowDownRight size={14} />}
             {t === TipoTransacao.RECEITA && <ArrowUpRight size={14} />}
             {t === TipoTransacao.TRANSFERENCIA && <ArrowLeftRight size={14} />}
             <span>
               {t === TipoTransacao.DESPESA ? 'Despesa' : t === TipoTransacao.RECEITA ? 'Receita' : 'Transferência'}
             </span>
           </label>
         ))}
      </div>

      {/* Description & Value */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="descricao">Descrição</Label>
          <Input
            id="descricao"
            placeholder="Ex: Almoço, Salário, Compra..."
            autoFocus
            className={cn(
              "bg-transparent border-border/50",
              errors.descricao && "border-red-500/50"
            )}
            {...register("descricao")}
          />
          {errors.descricao && <p className="text-red-400 text-xs mt-1">{errors.descricao.message}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="valor">
            {watch("isRecorrente") && watch("valorVariavel") ? "Valor Estimado (R$)" : "Valor (R$)"}
          </Label>
          <Controller
            name="valor"
            control={control}
            render={({ field: { onChange, value } }) => (
               <NumericFormat
                 value={value || ""}
                 thousandSeparator="."
                 decimalSeparator=","
                 prefix="R$ "
                 decimalScale={2}
                 onFocus={() => { lastEditedSimRef.current = "total"; }}
                 fixedDecimalScale
                 allowNegative={false}
                 onValueChange={(values) => onChange(values.floatValue || 0)}
                 customInput={Input}
                 className={cn(
                   "bg-transparent text-lg font-medium border-border/50",
                   tipoSelecionado === TipoTransacao.DESPESA ? 'text-red-400' :
                   tipoSelecionado === TipoTransacao.RECEITA ? 'text-green-400' : 'text-blue-400',
                   errors.valor && "border-red-500/50"
                 )}
                 placeholder="R$ 0,00"
               />
            )}
          />
          {watch("isRecorrente") && watch("valorVariavel") && (
            <p className="text-xs text-muted-foreground mt-1">Você poderá ajustar o valor real todo mês antes de pagar.</p>
          )}
          {errors.valor && <p className="text-red-400 text-xs mt-1">{errors.valor.message}</p>}
        </div>
      </div>

      {/* Dynamic Accounts & Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Origin Account */}
        <div className="space-y-2">
          <Label>{isTransferencia ? "Conta de Origem" : "Conta"}</Label>
          <Controller
            name="contaOrigemId"
            control={control}
            render={({ field }) => (
              <Popover open={openOrigem} onOpenChange={setOpenOrigem}>
                <PopoverTrigger render={
                  <button
                    type="button"
                    className={cn(
                      "group/button inline-flex h-10 w-full shrink-0 items-center justify-between rounded-lg border border-input bg-transparent px-2.5 text-sm font-medium transition-all outline-none select-none hover:bg-input/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                      !field.value && "text-muted-foreground",
                      errors.contaOrigemId && "border-red-500/50"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {field.value
                        ? (contas.find((c) => c.id === field.value)?.nome || "Selecione a conta")
                        : field.value === 0 ? "Nenhuma conta" : "Selecione a conta"}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </button>
                } />
                <PopoverContent className="w-72 p-0 glass-panel border-border/40 overflow-hidden">
                  <div className="flex flex-col h-full bg-popover">
                    <div className="flex items-center border-b px-3 h-10 shrink-0">
                      <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                      <input
                        placeholder="Buscar conta..."
                        className="flex h-full w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        value={searchOrigem}
                        onChange={(e) => setSearchOrigem(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div className="max-h-[300px] overflow-y-auto p-1 scrollbar-thin">
                      <button
                        type="button"
                        onClick={() => {
                          field.onChange(0);
                          setOpenOrigem(false);
                          setSearchOrigem("");
                        }}
                        className="w-full flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm text-amber-400 hover:bg-amber-400/10 transition-colors text-left font-medium"
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4 shrink-0",
                            field.value === 0 ? "opacity-100" : "opacity-0"
                          )}
                        />
                        <span className="truncate">Nenhuma conta</span>
                      </button>

                      {contas.filter(c => c.nome.toLowerCase().includes(searchOrigem.toLowerCase())).length === 0 && searchOrigem && (
                        <div className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta encontrada.</div>
                      )}
                      
                      {contas
                        .filter(c => c.tipo !== TipoConta.CARTAO_CREDITO)
                        .filter(c => c.nome.toLowerCase().includes(searchOrigem.toLowerCase()))
                        .length > 0 && (
                        <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider">Contas Bancárias</div>
                      )}
                      
                      {contas
                        .filter(c => c.tipo !== TipoConta.CARTAO_CREDITO)
                        .filter(c => c.nome.toLowerCase().includes(searchOrigem.toLowerCase()))
                        .map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              field.onChange(c.id);
                              setOpenOrigem(false);
                              setSearchOrigem("");
                            }}
                            className="w-full flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-colors text-left"
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4 shrink-0",
                                field.value === c.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            <span className="truncate">{c.nome}</span>
                          </button>
                        ))}

                      {contas
                        .filter(c => c.tipo === TipoConta.CARTAO_CREDITO)
                        .filter(c => c.nome.toLowerCase().includes(searchOrigem.toLowerCase()))
                        .length > 0 && (
                        <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider mt-2">Cartões de Crédito</div>
                      )}
                      
                      {contas
                        .filter(c => c.tipo === TipoConta.CARTAO_CREDITO)
                        .filter(c => c.nome.toLowerCase().includes(searchOrigem.toLowerCase()))
                        .map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              field.onChange(c.id);
                              setOpenOrigem(false);
                              setSearchOrigem("");
                            }}
                            className="w-full flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-colors text-left"
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4 shrink-0",
                                field.value === c.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            <span className="truncate">{c.nome}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            )}
          />
          {errors.contaOrigemId && <p className="text-red-400 text-xs mt-1">{errors.contaOrigemId.message}</p>}
        </div>

        {/* Dynamic Second Field */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label>{isTransferencia ? "Conta de Destino" : "Categoria"}</Label>
            {!isTransferencia && autoSuggestedCat && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-300">
                <Sparkles size={10} /> Auto-sugerida
              </span>
            )}
          </div>
          
          {isTransferencia ? (
            <Controller
              name="contaDestinoId"
              control={control}
              render={({ field }) => (
                <Popover open={openDestino} onOpenChange={setOpenDestino}>
                  <PopoverTrigger render={
                    <button
                      type="button"
                      className={cn(
                        "group/button inline-flex h-10 w-full shrink-0 items-center justify-between rounded-lg border border-input bg-transparent px-2.5 text-sm font-medium transition-all outline-none select-none hover:bg-input/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                        !field.value && "text-muted-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {field.value
                          ? contas.find((c) => c.id === field.value)?.nome
                          : "Selecione a conta destino"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </button>
                  } />
                  <PopoverContent className="w-72 p-0 glass-panel border-border/40 overflow-hidden">
                    <div className="flex flex-col h-full bg-popover">
                      <div className="flex items-center border-b px-3 h-10 shrink-0">
                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                        <input
                          placeholder="Buscar conta..."
                          className="flex h-full w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                          value={searchDestino}
                          onChange={(e) => setSearchDestino(e.target.value)}
                          autoFocus
                        />
                      </div>
                      <div className="max-h-[300px] overflow-y-auto p-1 scrollbar-thin">
                        {contas.filter(c => c.nome.toLowerCase().includes(searchDestino.toLowerCase())).length === 0 && (
                          <div className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta encontrada.</div>
                        )}
                        <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider">Contas Bancárias</div>
                        {contas
                          .filter(c => c.tipo !== TipoConta.CARTAO_CREDITO)
                          .filter(c => c.nome.toLowerCase().includes(searchDestino.toLowerCase()))
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                field.onChange(c.id);
                                setOpenDestino(false);
                                setSearchDestino("");
                              }}
                              className="w-full flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-colors text-left"
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4 shrink-0",
                                  field.value === c.id ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <span className="truncate">{c.nome}</span>
                            </button>
                          ))}
                        <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider mt-2">Cartões de Crédito</div>
                        {contas
                          .filter(c => c.tipo === TipoConta.CARTAO_CREDITO)
                          .filter(c => c.nome.toLowerCase().includes(searchDestino.toLowerCase()))
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                field.onChange(c.id);
                                setOpenDestino(false);
                                setSearchDestino("");
                              }}
                              className="w-full flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-colors text-left"
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4 shrink-0",
                                  field.value === c.id ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <span className="truncate">{c.nome}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            />
          ) : (
            <Controller
              name="categoriaId"
              control={control}
              render={({ field }) => (
                <Popover open={openCategoria} onOpenChange={setOpenCategoria}>
                  <PopoverTrigger render={
                    <button
                      type="button"
                      className={cn(
                        "group/button inline-flex h-10 w-full shrink-0 items-center justify-between rounded-lg border border-input bg-transparent px-2.5 text-sm font-medium transition-all outline-none select-none hover:bg-input/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                        !field.value && "text-muted-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {field.value
                          ? categorias.find((c) => c.id === field.value)?.nome
                          : "Selecione a categoria"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </button>
                  } />
                  <PopoverContent className="w-72 p-0 glass-panel border-border/40 overflow-hidden">
                    <div className="flex flex-col h-full bg-popover">
                      <div className="flex items-center border-b px-3 h-10 shrink-0">
                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                        <input
                          placeholder="Buscar categoria..."
                          className="flex h-full w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                          value={searchCategoria}
                          onChange={(e) => setSearchCategoria(e.target.value)}
                          autoFocus
                        />
                      </div>
                      <div className="max-h-[300px] overflow-y-auto p-1 scrollbar-thin">
                        {categorias
                          .filter(c => (c.tipo as string) === (tipoSelecionado as string))
                          .filter(c => c.nome.toLowerCase().includes(searchCategoria.toLowerCase()))
                          .length === 0 && (
                          <div className="py-6 text-center text-sm text-muted-foreground">Nenhuma categoria encontrada.</div>
                        )}
                        {categorias
                          .filter(c => (c.tipo as string) === (tipoSelecionado as string))
                          .filter(c => c.nome.toLowerCase().includes(searchCategoria.toLowerCase()))
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                field.onChange(c.id);
                                setOpenCategoria(false);
                                setSearchCategoria("");
                              }}
                              className="w-full flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-colors text-left"
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4 shrink-0",
                                  field.value === c.id ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <span className="truncate">{c.nome}</span>
                            </button>
                          ))}
                        <div className="p-2 border-t border-border/40 bg-black/20 mt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            className="w-full justify-start text-primary hover:text-primary hover:bg-primary/10 h-8 px-2"
                            onClick={() => {
                              setOpenCategoria(false);
                              setOpenNewCategoryDialog(true);
                            }}
                          >
                            <Plus size={14} className="mr-2" />
                            Nova Categoria
                          </Button>
                        </div>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            />
          )}

          {errors.contaDestinoId && isTransferencia && <p className="text-red-400 text-xs mt-1">{errors.contaDestinoId.message}</p>}
          {errors.categoriaId && !isTransferencia && <p className="text-red-400 text-xs mt-1">{errors.categoriaId.message}</p>}
        </div>

        {/* Modalidade / Agendamento — botões horizontais compactos */}
        {!isTransferencia && (
          <div className="space-y-1.5 md:col-span-2">
            <Label className="text-xs text-muted-foreground">Modalidade do Lançamento</Label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "UNICO", label: "À Vista / Simples", icon: Check },
                { id: "RECORRENTE", label: "Fixo / Assinatura", icon: Repeat },
                { id: "PARCELADO", label: "Parcelado / Financ.", icon: CalendarIcon },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModalidade(m.id as any)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-semibold transition-all",
                    modalidade === m.id 
                      ? "bg-white/15 border-white/55 text-white" 
                      : "bg-black/35 border-white/10 hover:bg-white/[0.05] hover:border-white/25 text-muted-foreground"
                  )}
                >
                  <m.icon size={13} className={modalidade === m.id ? "text-white shrink-0" : "shrink-0"} />
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Date & Pay Status row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="data">Data do Lançamento</Label>
          <div className="relative">
            <CalendarIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="data"
              type="date"
              className="pl-10 bg-transparent"
              {...register("data")}
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => shiftDate(-1)}
              className="text-[10px] font-semibold px-2 py-1 rounded-md border border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground hover:border-white/25 transition-colors"
            >
              ← -1 dia
            </button>
            <button
              type="button"
              onClick={() => setQuickDate(-1)}
              className="text-[10px] font-semibold px-2 py-1 rounded-md border border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground hover:border-white/25 transition-colors"
            >
              Ontem
            </button>
            <button
              type="button"
              onClick={() => setQuickDate(0)}
              className="text-[10px] font-semibold px-2 py-1 rounded-md border border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground hover:border-white/25 transition-colors"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => shiftDate(1)}
              className="text-[10px] font-semibold px-2 py-1 rounded-md border border-white/10 bg-white/[0.04] text-muted-foreground hover:text-foreground hover:border-white/25 transition-colors"
            >
              +1 dia →
            </button>
          </div>
        </div>

        {!isRecorrente && !isCartao && !isTransferencia && (
          <div className="flex items-center space-x-2 py-2 px-4 rounded-lg border border-green-500/20 bg-green-500/5">
            <Controller
              name="isPago"
              control={control}
              render={({ field }) => (
                <Checkbox 
                  id="isPago" 
                  checked={field.value} 
                  onCheckedChange={field.onChange} 
                />
              )}
            />
            <Label htmlFor="isPago" className="cursor-pointer text-sm font-medium flex items-center gap-2">
              <Check size={16} className="text-green-500" />
              Já foi {tipoSelecionado === TipoTransacao.RECEITA ? 'recebido' : 'pago'}
            </Label>
          </div>
        )}
      </div>

      {/* Recurrence Details */}
      {isRecorrente && (
        <div className="p-4 rounded-lg border border-primary/20 bg-primary/5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2 text-primary">
            <Repeat size={18} />
            <span className="text-sm font-semibold uppercase tracking-wider">Configuração de Recorrência</span>
          </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-primary/10">
              <div className="space-y-2 relative">
                <Label>Periodicidade</Label>
                <Controller
                  name="periodicidade"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={(val) => field.onChange(val)} value={field.value || ""}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione a frequência">
                          {field.value === "DIARIA" ? "Diariamente" :
                           field.value === "SEMANAL" ? "Semanalmente" :
                           field.value === "QUINZENAL" ? "Quinzenalmente" :
                           field.value === "MENSAL" ? "Mensalmente" :
                           field.value === "ANUAL" ? "Anualmente" : "Selecione a frequência"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DIARIA">Diariamente</SelectItem>
                        <SelectItem value="SEMANAL">Semanalmente</SelectItem>
                        <SelectItem value="QUINZENAL">Quinzenalmente</SelectItem>
                        <SelectItem value="MENSAL">Mensalmente</SelectItem>
                        <SelectItem value="ANUAL">Anualmente</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.periodicidade && <p className="text-red-400 text-xs mt-1">{errors.periodicidade.message}</p>}
              </div>

              <div className="space-y-2 relative">
                <Label htmlFor="dataFim">Data de Término (Opcional)</Label>
                <div className="relative">
                  <CalendarIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    id="dataFim"
                    type="date"
                    className="pl-10 bg-transparent"
                    {...register("dataFim")}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-2 border-t border-primary/10">
              <Controller
                name="valorVariavel"
                control={control}
                render={({ field }) => (
                  <Checkbox 
                    id="valorVariavel" 
                    checked={field.value} 
                    onCheckedChange={field.onChange} 
                  />
                )}
              />
              <Label htmlFor="valorVariavel" className="cursor-pointer text-sm font-medium">
                Valor variável? (Ex: Conta de água, luz)
              </Label>
            </div>
        </div>
      )}

      {/* Credit Card Details row */}
      {isCartao && isDespesa && !isRecorrente && (
        <div className="p-4 rounded-lg border border-orange-500/20 bg-orange-500/5 space-y-4">
          <div className="flex items-center gap-2 text-orange-500">
            <CreditCard size={18} />
            <span className="text-sm font-semibold uppercase tracking-wider">Configurações de Fatura</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <div className="space-y-2">
                <Label htmlFor="parcelas">Número de Parcelas</Label>
                <NumericFormat
                  id="parcelas"
                  value={watch("parcelas") || ""}
                  allowNegative={false}
                  decimalScale={0}
                  onValueChange={(values) => {
                    const val = values.floatValue || 1;
                    setValue("parcelas", val);
                  }}
                  customInput={Input}
                  className="bg-transparent"
                  placeholder="1"
                />
                <p className="text-[10px] text-muted-foreground">O valor total será dividido em parcelas mensais.</p>
             </div>
             <div className="flex items-end pb-3">
                <div className="text-xs text-orange-400 font-medium">
                  {watch("parcelas") && (watch("parcelas") || 0) > 1 ? (
                    <span>Previsão: {watch("parcelas")}x de R$ {(watchValor / (watch("parcelas") || 1)).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                  ) : (
                    <span>À vista na próxima fatura</span>
                  )}
                </div>
             </div>
          </div>
        </div>
      )}

      {/* Manual Installments / Financiamento / Boleto / Empréstimo / Saldo Aberto */}
      {isParcelado && !isCartao && (
        <div className="p-4 rounded-xl border border-purple-500/25 bg-purple-500/[0.06] space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-purple-300">
              <CalendarIcon size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">Modalidade &amp; Parcelamento</span>
            </div>
            <span className="text-[10px] text-emerald-300">Categoria vinculada automaticamente</span>
          </div>

          {/* Chips de Modalidade da Dívida */}
          <div className="flex flex-wrap gap-1.5">
            {MODALIDADES_DIVIDA_OPTS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModalidadeDivida(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                  modalidadeDivida === opt.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-black/35 border-white/10 text-muted-foreground hover:text-foreground hover:border-white/25"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-4 pt-3 border-t border-purple-500/15">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Empréstimo ou Saldo Aberto -> Lista de Pessoas + Nova Pessoa no dropdown */}
              {modalidadeDivida === "EMPRESTIMO" || modalidadeDivida === "SALDO_ABERTO" ? (
                <div className="space-y-2">
                  <Label className="text-xs">Pessoa</Label>
                  <Controller
                    name="pessoaId"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={(val) => {
                          if (val === "new") {
                            setInlinePessoaOpen(true);
                          } else {
                            field.onChange(val ? parseInt(val) : null);
                          }
                        }}
                        value={field.value?.toString() || ""}
                      >
                        <SelectTrigger className="w-full bg-black/40 border-white/15">
                          <SelectValue placeholder="Selecione a pessoa" />
                        </SelectTrigger>
                        <SelectContent className="max-h-[300px] min-w-[220px]">
                          <SelectItem value="new" className="text-emerald-400 font-semibold cursor-pointer">
                            + Nova Pessoa
                          </SelectItem>
                          {pessoas.map((p) => (
                            <SelectItem key={p.id} value={p.id?.toString() || ""}>
                              {p.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              ) : (
                /* Financiamento / Boleto / Carnê / Outros -> Instituição / Credor */
                <div className="space-y-2">
                  <Label className="text-xs">Instituição / Credor</Label>
                  <Input
                    type="text"
                    value={credorDivida}
                    onChange={(e) => setCredorDivida(e.target.value)}
                    placeholder="Ex: Santander Financiamento, FIAP..."
                    className="bg-black/40 border-white/15"
                  />
                </div>
              )}

              {/* Saldo Aberto -> Referência Mensal; demais -> Quantidade de Parcelas */}
              {modalidadeDivida === "SALDO_ABERTO" ? (
                <div className="space-y-2">
                  <Label className="text-xs">Referência Mensal (R$ — opcional)</Label>
                  <NumericFormat
                    value={refMensalSaldoAberto || ""}
                    thousandSeparator="."
                    decimalSeparator=","
                    prefix="R$ "
                    decimalScale={2}
                    fixedDecimalScale
                    allowNegative={false}
                    placeholder="Ex: R$ 600,00"
                    onValueChange={(v) => setRefMensalSaldoAberto(v.floatValue || 0)}
                    customInput={Input}
                    className="bg-black/40 border-white/15 font-bold tabular-nums"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label className="text-xs">Quantidade de Parcelas</Label>
                  <Input
                    type="number"
                    min={2}
                    max={360}
                    {...register("numParcelas")}
                    placeholder="Ex: 15"
                    className="bg-black/40 border-white/15 font-bold tabular-nums"
                  />
                  {errors.numParcelas && (
                    <p className="text-red-400 text-xs mt-1">{errors.numParcelas.message}</p>
                  )}
                </div>
              )}
            </div>

            {/* Simulador Bidirecional Valor Total <-> Valor de Cada Parcela */}
            {modalidadeDivida !== "SALDO_ABERTO" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-black/40 border border-white/10">
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">
                    Valor de Cada Parcela (R$) ↔ Simula Total
                  </Label>
                  <NumericFormat
                    value={valorParcelaSim || ""}
                    thousandSeparator="."
                    decimalSeparator=","
                    prefix="R$ "
                    decimalScale={2}
                    fixedDecimalScale
                    allowNegative={false}
                    placeholder="Ex: R$ 1.361,20"
                    onValueChange={(v) => {
                      const val = v.floatValue || 0;
                      lastEditedSimRef.current = "parcela";
                      setValorParcelaSim(val);
                      const qtd = Number(numParcelasCount) || 0;
                      if (qtd >= 2 && val > 0) {
                        setValue("valor", Math.round(val * qtd * 100) / 100);
                      }
                    }}
                    customInput={Input}
                    className="bg-black/50 border-white/15 font-bold tabular-nums"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-200 tabular-nums">
                    {Number(numParcelasCount) >= 2 && watchValor > 0 ? (
                      <>
                        <strong>{numParcelasCount}x</strong> de{" "}
                        <strong>
                          R$ {(watchValor / Number(numParcelasCount)).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>{" "}
                        · Total:{" "}
                        <strong>
                          R$ {watchValor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </>
                    ) : (
                      <span>Informe o Total ou o Valor da Parcela e a quantidade</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {modalidadeDivida !== "SALDO_ABERTO" && showPreview && manualParcelas.length > 0 && (
              <div className="mt-2 space-y-2">
                <Label className="text-xs text-purple-400 uppercase tracking-widest font-bold">Resumo das Parcelas</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-40 overflow-y-auto pr-1">
                  {manualParcelas.map((p) => (
                    <div key={p.id} className="p-2 rounded border border-purple-500/15 bg-black/30 text-[10px]">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-muted-foreground">{p.id}ª</span>
                        <span className="text-purple-300 font-semibold tabular-nums">
                          R$ {p.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="text-muted-foreground flex items-center gap-1">
                        <CalendarIcon size={8} />
                        {format(new Date(p.vencimento + "T12:00:00"), "dd/MM/yy")}
                      </div>
                    </div>
                  ))}
                </div>
                {somaParcelas !== watchValor && (
                  <p className="text-[10px] text-orange-400 italic">
                    * Ajuste de centavos aplicado na última parcela. Total: R$ {somaParcelas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Observações Recolhível */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setObsOpen((o) => !o)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-white/20 transition-colors"
        >
          <span>Observações (Opcional)</span>
          <ChevronDown size={14} className={`transition-transform ${obsOpen ? "rotate-180" : ""}`} />
        </button>
        {obsOpen && (
          <Input
            id="observacao"
            placeholder="Ex: Notas adicionais sobre o lançamento..."
            className="bg-black/40 border-border/50"
            {...register("observacao")}
          />
        )}
      </div>

      {/* Checkbox Atualizar Checkpoint Onde eu parei */}
      {!initialData?.id && contaOrigemSelecionada && (
        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 cursor-pointer text-xs text-emerald-200">
          <Checkbox
            checked={marcarCheckpoint}
            onCheckedChange={(checked) => setMarcarCheckpoint(Boolean(checked))}
          />
          <span>
            <strong>📍 Atualizar ponto &ldquo;Onde eu parei&rdquo;</strong> de{" "}
            <strong>{contaSelecionadaObj?.nome || "esta conta"}</strong> com este lançamento
          </span>
        </label>
      )}

      {/* Footer Buttons */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-border/40">
         <Button type="button" variant="ghost" onClick={onSuccess} disabled={isSaving}>
            Cancelar
         </Button>
         {!initialData?.id && (
           <Button 
             type="submit" 
             variant="outline"
             className="px-5 transition-all hover:scale-[1.02] active:scale-[0.98] border-border/50 hover:bg-white/5"
             disabled={isSaving}
             onClick={() => { closeAfterSaveRef.current = false; }}
           >
              <Save className="h-4 w-4 mr-1.5" />
              {isSaving && !closeAfterSaveRef.current ? "Salvando..." : "Salvar e Próximo"}
           </Button>
         )}
         <Button 
           type="submit" 
           className={cn(
             "px-6 transition-all hover:scale-[1.02] active:scale-[0.98]",
             tipoSelecionado === TipoTransacao.RECEITA ? "bg-green-600 hover:bg-green-500 text-white" :
             tipoSelecionado === TipoTransacao.TRANSFERENCIA ? "bg-blue-600 hover:bg-blue-500 text-white" : "bg-primary text-primary-foreground"
           )}
           disabled={isSaving}
           onClick={() => { closeAfterSaveRef.current = true; }}
         >
            <LogOut className="h-4 w-4 mr-1.5" />
            {isSaving && closeAfterSaveRef.current ? "Salvando..." : (initialData?.id ? "Atualizar" : "Salvar e Sair")}
         </Button>
      </div>

    </form>
    
    <PessoaFormDialog 
        open={inlinePessoaOpen} 
        onOpenChange={setInlinePessoaOpen} 
        onSuccessCallback={onPessoaCriada} 
      />
      <CategoriaFormDialog
        open={openNewCategoryDialog}
        onOpenChange={setOpenNewCategoryDialog}
        initialData={{ tipo: (tipoSelecionado as any) === "RECEITA" ? TipoCategoria.RECEITA : TipoCategoria.DESPESA }}
        onSuccess={(newCat) => {
          if (newCat) {
            setValue("categoriaId", newCat.id);
          }
        }}
      />
    </>
  );
}
