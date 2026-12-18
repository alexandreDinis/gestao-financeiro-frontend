export type ProvedorIa = "MUSE" | "CLAUDE" | "GEMINI" | "OPENAI" | "OPENAI_COMPATIBLE";
export type TipoAnaliseIa = "GASTOS" | "ORCAMENTO_FIXOS" | "PATRIMONIO" | "METAS" | "LIVRE";

export interface IaConfig {
  id?: number | null;
  provedor: ProvedorIa;
  modelo: string;
  baseUrl?: string | null;
  chaveEnvRef: string;
  chaveConfiguradaNoAmbiente: boolean;
  ativo: boolean;
  padrao: boolean;
  limiteMensalChamadas: number;
  chamadasNoMes: number;
}

export interface AnaliseIa {
  id: number;
  tipo: TipoAnaliseIa;
  referenciaPeriodo?: string | null;
  pergunta: string;
  contextoResumoJson: string;
  resposta: string;
  provedor: ProvedorIa;
  modelo: string;
  tokensEntrada?: number | null;
  tokensSaida?: number | null;
  duracaoMs?: number | null;
  criadoEm: string;
}

export interface TokenAssistenteResumo {
  id: number;
  nome: string;
  prefixoToken: string;
  escopos: string[];
  ativo: boolean;
  expiraEm?: string | null;
  ultimoUsoEm?: string | null;
  ultimoIp?: string | null;
  revogadoEm?: string | null;
  criadoEm: string;
}

export interface TokenAssistenteCriado {
  id: number;
  nome: string;
  prefixoToken: string;
  tokenPuroExibirUmaVez: string;
  escopos: string[];
  expiraEm?: string | null;
}
