// ===== API Response Wrapper =====
export interface ApiMeta {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ApiError {
  code: string;
  message: string;
  field?: string;
  details?: Record<string, any>;
}

export interface ApiResponse<T> {
  data: T;
  meta?: ApiMeta;
  errors?: ApiError[];
}

export interface UltimaTransacaoResponse {
  id: number;
  descricao: string;
  valor: number;
  tipo: "RECEITA" | "DESPESA" | "TRANSFERENCIA";
  status: string;
  data: string;
  createdAt: string;
  contaId?: number;
  contaNome?: string;
  categoriaId?: number;
  categoriaNome?: string;
  categoriaCor?: string;
}

// ===== Enums =====
export enum TipoConta {
  CORRENTE = "CORRENTE",
  POUPANCA = "POUPANCA",
  CARTEIRA = "CARTEIRA",
  INVESTIMENTO = "INVESTIMENTO",
  CARTAO_CREDITO = "CARTAO_CREDITO",
}

export const TIPO_CONTA_LABELS: Record<TipoConta, string> = {
  [TipoConta.CORRENTE]: "Corrente",
  [TipoConta.POUPANCA]: "Poupança",
  [TipoConta.CARTEIRA]: "Carteira",
  [TipoConta.INVESTIMENTO]: "Investimento",
  [TipoConta.CARTAO_CREDITO]: "Cartão de Crédito",
};

export enum TipoCategoria {
  RECEITA = "RECEITA",
  DESPESA = "DESPESA",
}

export const TIPO_CATEGORIA_LABELS: Record<TipoCategoria, string> = {
  [TipoCategoria.RECEITA]: "Receita",
  [TipoCategoria.DESPESA]: "Despesa",
};

// ==========================================
// TRANSAÇÕES (Lançamentos)
// ==========================================

export enum TipoTransacao {
  RECEITA = "RECEITA",
  DESPESA = "DESPESA",
  TRANSFERENCIA = "TRANSFERENCIA",
}

export enum StatusTransacao {
  PENDENTE = "PENDENTE",
  PAGO = "PAGO",
  ATRASADO = "ATRASADO",
  CANCELADO = "CANCELADO",
}

export enum DirecaoLancamento {
  DEBITO = "DEBITO",
  CREDITO = "CREDITO",
}

export enum OrigemLancamento {
  TRANSACAO = "TRANSACAO",
  PARCELA = "PARCELA",
  AJUSTE = "AJUSTE",
  ESTORNO = "ESTORNO",
  JUROS = "JUROS",
  FATURA = "FATURA",
}

export enum OrigemVencimento {
  TRANSACAO = "TRANSACAO",
  PARCELA = "PARCELA",
  FATURA = "FATURA",
  RECORRENCIA = "RECORRENCIA",
}

export enum TipoMovimentacao {
  RECEITA = "RECEITA",
  DESPESA = "DESPESA",
}

export type TipoDespesa = "FIXA" | "VARIAVEL";
export type TipoRecorrencia = "FIXA" | "VARIAVEL";
export type StatusRecorrencia = "ATIVA" | "PAUSADA" | "ENCERRADA";

export interface Recorrencia {
  id: number;
  descricao: string;
  valor: number;
  diaVencimento: number;
  tipo: TipoRecorrencia;
  status: StatusRecorrencia;
  dataInicio: string;
  dataFim?: string | null;
  categoria?: Categoria;
  conta?: Conta;
  valorVariavel?: boolean;
  createdAt: string;
}

export interface LancamentoLegResponse {
  id: number;
  contaId: number;
  contaNome: string;
  valor: number;
  direcao: DirecaoLancamento;
  descricao: string;
}

export interface LancamentoResponse {
  id: number;
  descricao: string;
  valor: number;
  dataReferencia: string;
  tipo: TipoTransacao;
  numeroParcela?: number;
  totalParcelas?: number;
  origem: OrigemLancamento;
  categoria?: string;
  conta?: string;
  status: StatusTransacao;
  transacaoId: number;
  geradoAutomaticamente?: boolean;
  tipoDespesa?: TipoDespesa;
  valorPrevisto?: number;
}

export interface TransacaoResponse {
  id: number;
  descricao: string;
  valor: number;
  data: string; // ISO date format (YYYY-MM-DD)
  dataVencimento?: string;
  dataPagamento?: string;
  tipo: TipoTransacao;
  tipoDespesa?: TipoDespesa;
  status: StatusTransacao;
  observacao?: string;
  categoria?: Categoria;
  lancamentos: LancamentoLegResponse[];
  createdAt: string;
  geradoAutomaticamente: boolean;
  recorrenciaId?: number;
  referencia?: string; // YYYY-MM
  valorPrevisto?: number;
}

export interface TransacaoRequest {
  descricao: string;
  valor: number;
  data: string; // ISO string 
  dataVencimento?: string | null;
  tipo: TipoTransacao;
  tipoDespesa?: TipoDespesa | null;
  categoriaId?: number | null;
  contaOrigemId: number; // For Receita/Despesa, the primary account. For Transfer, the source account.
  contaDestinoId?: number | null; // Used only for transfers
  observacao?: string;
  idempotencyKey?: string;
  valorPrevisto?: number;
}

// ===== Conta (Account) =====
export interface Conta {
  id: number;
  nome: string;
  tipo: TipoConta;
  saldoInicial: number;
  saldoAtual: number;
  cor: string | null;
  icone: string | null;
  ativa: boolean;
  dataUltimaConciliacao?: string | null;
  notaUltimaConciliacao?: string | null;
  createdAt: string;
}

export interface ContaRequest {
  nome: string;
  tipo: TipoConta;
  saldoInicial: number;
  cor?: string;
  icone?: string;
}

// ===== Categoria (Category) =====
export interface Categoria {
  id: number;
  nome: string;
  tipo: TipoCategoria;
  cor: string | null;
  icone: string | null;
  categoriaPaiId: number | null;
  categoriaPaiNome: string | null;
  createdAt: string;
}

export interface CategoriaRequest {
  nome: string;
  tipo: TipoCategoria;
  cor?: string;
  icone?: string;
  categoriaPaiId?: number | null;
}

// ==========================================
// DASHBOARD V2
// ==========================================

export interface SaldoConta {
  id: number;
  nome: string;
  tipo: string;
  saldo: number;
}

export interface ResumoMes {
  receitas: number;
  despesas: number;
  saldo: number;
}

export interface ComparativoMes {
  receitasMesAtual: number;
  receitasMesAnterior: number;
  variacaoReceitasPercent: number;
  despesasMesAtual: number;
  despesasMesAnterior: number;
  variacaoDespesasPercent: number;
}

export interface ProjecaoMes {
  diasDecorridos: number;
  diasTotais: number;
  receitasProjetadas: number;
  despesasProjetadas: number;
  saldoProjetado: number;
  receitasPendentes: number;
  despesasPendentes: number;
}

export interface GastoPorCategoria {
  categoriaId: number;
  nomeCategoria: string;
  total: number;
  percentualSobreTotal: number;
}

export interface FluxoMensal {
  ano: number;
  mes: number;
  mesLabel: string;
  receitas: number;
  despesas: number;
  saldo: number;
}

export interface UltimaTransacao {
  id: number;
  descricao: string;
  valor: number;
  tipo: string;
  status: string;
  data: string;
  categoria: string;
  conta: string;
  valorPrevisto?: number;
}

export interface Vencimento {
  idUnico: string;
  transacaoId?: number | null;
  parcelaId?: number | null;
  contaId?: number | null;
  dividaId?: number | null;
  pausarPrevisao?: boolean;
  descricao: string;
  valor: number;
  dataVencimento: string;
  diasRestantes: number;
  conta: string;
  origem: OrigemVencimento;
  tipo: TipoMovimentacao;
  atrasado: boolean;
  venceHoje: boolean;
  valorPrevisto?: number;
}

export interface ProximosVencimentosDashboard {
  proximos7Dias: Vencimento[];
  proximos15Dias: Vencimento[];
  proximos30Dias: Vencimento[];
  totalVencer7Dias: number;
  totalVencer30Dias: number;
}

export interface ResumoMeta {
  id: number;
  nome: string;
  valorAlvo: number;
  valorAtual: number;
  percentualConcluido: number;
  prazo: string;
  atrasada: boolean;
}

export interface SubcategoriaGasto {
  nome: string;
  gasto: number;
}

export interface ResumoOrcamento {
  orcamentoId: number;
  categoria: string;
  limite: number;
  gasto: number;
  disponivel: number;
  percentualUtilizado: number;
  estourado: boolean;
  subcategorias?: SubcategoriaGasto[];
}

export interface ResumoCartao {
  cartaoId: number;
  nome: string;
  limite: number;
  utilizado: number;
  disponivel: number;
  percentualUtilizado: number;
  faturaAtual: number;
  proximoVencimento: string;
}

export interface AlertaDashboard {
  tipo: string;
  mensagem: string;
  nivel: "INFO" | "AVISO" | "CRITICO";
  score: number;
}

export interface DashboardResponse {
  saldoTotal: number;
  saldoPorConta: SaldoConta[];
  mesAtual: ResumoMes;
  comparativo: ComparativoMes;
  projecao: ProjecaoMes;
  gastosPorCategoria: GastoPorCategoria[];
  fluxoCaixaSeisMeses: FluxoMensal[];
  ultimasTransacoes: UltimaTransacao[];
  proximosVencimentos: ProximosVencimentosDashboard;
  metas: ResumoMeta[];
  orcamentos: ResumoOrcamento[];
  cartoes: ResumoCartao[];
  alertas: AlertaDashboard[];
}

// ==========================================
// RELATÓRIO DE GASTOS MENSAIS
// ==========================================

export interface TransacaoRelatorio {
  id: number;
  descricao: string;
  valor: number;
  data: string;
  status: string;
  origem?: string; // "CARTAO" para parcelas de cartão de crédito
}

export interface SubcategoriaRelatorio {
  subcategoriaId: number;
  nome: string;
  cor: string | null;
  icone: string | null;
  totalSubcategoria: number;
  percentual: number;
  transacoes: TransacaoRelatorio[];
}

export interface CategoriaRelatorio {
  categoriaId: number | null;
  nome: string;
  cor: string | null;
  icone: string | null;
  totalCategoria: number;
  percentual: number;
  subcategorias: SubcategoriaRelatorio[];
  transacoesDiretas: TransacaoRelatorio[];
}

export interface RelatorioGastosMensais {
  mes: number;
  ano: number;
  totalGeral: number;
  categorias: CategoriaRelatorio[];
}

export interface RelatorioReceitasMensais {
  mes: number;
  ano: number;
  totalMes: number;
  totalAno: number;
  mediaMensal: number;
  categorias: CategoriaRelatorio[];
}
