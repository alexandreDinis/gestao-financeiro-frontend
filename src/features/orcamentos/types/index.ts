export interface OrcamentoResponse {
  id: number;
  categoria: { id: number; nome: string };
  limite: number;
  mes: number;
  ano: number;
}

export interface ItemCompromissoOrcamento {
  nome: string;
  origem: "FIXA" | "DIVIDA" | "PARCELADO" | "VARIAVEL" | string;
  valor: number;
}

export interface OrcamentoResumoResponse {
  orcamentoId: number;
  categoriaId: number;
  categoriaNome: string;
  categoriaCor: string;
  limite: number;
  gasto: number;
  gastoFixo: number;
  gastoVariavel: number;
  restante: number;
  percentual: number;
  subcategorias?: {
    categoriaId: number;
    nome: string;
    cor: string;
    gasto: number;
  }[];
  itensFixos?: ItemCompromissoOrcamento[];
}

export interface OrcamentoRequest {
  categoriaId: number;
  mes: number;
  ano: number;
  limite: number;
}

export interface OrcamentoSugestaoResponse {
  categoriaId: number;
  categoriaNome: string;
  categoriaCor: string;
  pisoFixoMes: number;
  mediaVariavelHistorica: number;
  mediaHistorica: number;
  limiteAtual: number | null;
  limiteSugerido: number;
  itensFixos?: ItemCompromissoOrcamento[];
  itensVariaveis?: ItemCompromissoOrcamento[];
}

export interface OrcamentoItemLoteRequest {
  categoriaId: number;
  limite: number;
}

export interface GerarOrcamentoLoteRequest {
  mes: number;
  ano: number;
  orcamentos: OrcamentoItemLoteRequest[];
}
