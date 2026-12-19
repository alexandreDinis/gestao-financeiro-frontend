export type ProvedorConexao = "PLUGGY" | "OFX" | "CSV" | "ARQUIVO_MANUAL";
export type StatusItemImportado = "PENDENTE" | "APROVADO" | "CONCILIADO" | "IGNORADO" | "DUPLICADO";
export type AcaoStaging =
  | "CATEGORIZAR"
  | "TRANSFERENCIA"
  | "CONCILIAR_TRANSACAO"
  | "CONCILIAR_FATURA"
  | "CONCILIAR_DIVIDA"
  | "CONCILIAR_RECORRENCIA"
  | "IGNORAR";
export type OrigemSugestaoStaging = "REGRA_APRENDIDA" | "MATCH_SISTEMA" | "ASSISTENTE_SETE";
export type TipoMovimentoImportado = "DEBITO" | "CREDITO" | "PIX" | "BOLETO" | "CARTAO" | "TRANSFERENCIA" | "OUTRO";
export type TipoMatchStaging = "TRANSACAO" | "PARCELA_CARTAO" | "RECORRENCIA" | "PARCELA_DIVIDA" | "FATURA_CARTAO" | "CONTA_DESTINO";
export type TipoCorrespondenciaRegra = "CONTEM" | "COMECA_COM" | "EXATO";
export type DirecaoMovimento = "ENTRADA" | "SAIDA";

export interface ItemImportado {
  id: number;
  provedor: ProvedorConexao;
  dataOriginal: string;
  dataFinal?: string | null;
  descricaoOriginal: string;
  descricaoFinal?: string | null;
  valorOriginal: number;
  valorFinal?: number | null;
  tipoMovimento: TipoMovimentoImportado;
  parcelaAtual?: number | null;
  totalParcelas?: number | null;
  status: StatusItemImportado;
  acaoSugerida: AcaoStaging;
  origemSugestao?: OrigemSugestaoStaging | null;
  justificativaSugestao?: string | null;
  contaOrigemId?: number | null;
  contaOrigemNome?: string | null;
  cartaoOrigemId?: number | null;
  cartaoOrigemNome?: string | null;
  categoriaSugeridaId?: number | null;
  categoriaSugeridaNome?: string | null;
  contaDestinoSugeridaId?: number | null;
  contaDestinoSugeridaNome?: string | null;
  matchSugeridoTipo?: TipoMatchStaging | null;
  matchSugeridoId?: number | null;
  categoriaId?: number | null;
  categoriaNome?: string | null;
  transacaoId?: number | null;
  parcelaId?: number | null;
}

export interface CaixaEntradaResumo {
  pendentes: number;
  prontosParaAprovacao: number;
  conciliacoesETransferencias: number;
  aprovadosTotal: number;
  ignoradosTotal: number;
}

export interface ImportacaoArquivoResponse {
  provedor: string;
  itensLidos: number;
  itensNovos: number;
  itensDuplicados: number;
  itensIgnoradosPorCorte: number;
  itensComSugestao: number;
}

export interface AprovarItemPayload {
  acao?: AcaoStaging;
  categoriaId?: number | null;
  contaDestinoId?: number | null;
  matchId?: number | null;
  descricaoFinal?: string;
  valorFinal?: number;
  dataFinal?: string;
  parcelas?: number;
  lembrarRegra?: boolean;
  padraoRegraCustom?: string;
  modoParcelamento?: "PARCELADA" | "UNICA";
  mesFatura?: string;
}

export interface AprovarLotePayload {
  itens: Array<{
    itemId: number;
    dados?: AprovarItemPayload;
  }>;
}

export interface AprovarLoteResponse {
  totalRecebidos: number;
  totalAprovados: number;
  totalErros: number;
  resultados: Array<{
    itemId: number;
    sucesso: boolean;
    transacaoId?: number | null;
    mensagem: string;
  }>;
}

export interface RegraCategorizacao {
  id: number;
  padraoDescricao: string;
  tipoCorrespondencia: TipoCorrespondenciaRegra;
  direcao?: DirecaoMovimento | null;
  acaoSugerida: AcaoStaging;
  categoriaId?: number | null;
  categoriaNome?: string | null;
  contaDestinoPadraoId?: number | null;
  contaDestinoPadraoNome?: string | null;
  prioridade: number;
  vezesAplicada: number;
  ativa: boolean;
}

export interface RegraCategorizacaoPayload {
  padraoDescricao: string;
  tipoCorrespondencia?: TipoCorrespondenciaRegra;
  direcao?: DirecaoMovimento | null;
  acaoSugerida?: AcaoStaging;
  categoriaId?: number | null;
  contaDestinoPadraoId?: number | null;
  prioridade?: number;
  ativa?: boolean;
}
