export type ClasseAtivo =
  | "ACAO"
  | "FII"
  | "ETF"
  | "BDR"
  | "CDB"
  | "LCI"
  | "LCA"
  | "TESOURO"
  | "FUNDO"
  | "CRIPTO"
  | "OUTRO";

export type TipoMovimentacaoInvestimento =
  | "COMPRA"
  | "VENDA"
  | "APORTE"
  | "RESGATE"
  | "DIVIDENDO"
  | "JCP"
  | "RENDIMENTO"
  | "BONIFICACAO"
  | "DESDOBRAMENTO"
  | "TAXA";

export interface AtivoInvestimento {
  id: number;
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  moeda: string;
  emissor?: string | null;
  indexador?: string | null;
  taxaContratada?: number | null;
  dataVencimento?: string | null;
  liquidez?: string | null;
}

export interface PosicaoInvestimento {
  id: number;
  ativoId: number;
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  emissor?: string | null;
  indexador?: string | null;
  taxaContratada?: number | null;
  dataVencimento?: string | null;
  liquidez?: string | null;
  contaInvestimentoId: number;
  contaInvestimentoNome: string;
  quantidade: number;
  precoMedio: number;
  precoAtual?: number | null;
  custoTotal: number;
  valorBrutoAtual: number;
  resultadoValor: number;
  resultadoPercentual: number;
  percentualCarteira: number;
  dataReferencia: string;
  fonte: string;
}

export interface MovimentacaoInvestimento {
  id: number;
  ativoId: number;
  codigo: string;
  nomeAtivo: string;
  classe: ClasseAtivo;
  contaInvestimentoId: number;
  contaInvestimentoNome: string;
  tipo: TipoMovimentacaoInvestimento;
  data: string;
  quantidade?: number | null;
  precoUnitario?: number | null;
  valorTotal: number;
  status: string;
}

export interface InvestimentoResumo {
  patrimonioAtivos: number;
  saldoContasInvestimento: number;
  patrimonioConsolidado: number;
  custoTotalAtivos: number;
  resultadoTotalValor: number;
  resultadoTotalPercentual: number;
  proventos12Meses: number;
  mediaMensalProventos: number;
  alocacaoPorClasse: Array<{
    classe: string;
    valor: number;
    percentual: number;
  }>;
  evolucaoPatrimonial: Array<{
    referencia: string;
    valorTotal: number;
  }>;
  metas: Array<{
    metaId?: number | null;
    nome: string;
    tipoMeta: string;
    valorAtual: number;
    valorAlvo: number;
    faltante: number;
    percentualConcluido: number;
  }>;
}
