export type StatusConexao =
  | "AGUARDANDO_AUTORIZACAO"
  | "ATIVA"
  | "EXPIRADA"
  | "ERRO"
  | "REVOGADA";

export type TipoVinculoExterno = "CONTA" | "CARTAO" | "INVESTIMENTO";
export type StatusSyncExecucao = "RODANDO" | "SUCESSO" | "PARCIAL" | "ERRO";
export type OrigemSync = "MANUAL" | "AGENDADA" | "UPLOAD_ARQUIVO";

export interface PluggyStatusAmbiente {
  credenciaisConfiguradas: boolean;
  modoOperacao: string;
}

export interface ConexaoExterna {
  id: number;
  provedor: string;
  itemIdExterno: string;
  instituicaoNome: string;
  instituicaoLogoUrl?: string | null;
  status: StatusConexao;
  dataCorteInicial?: string | null;
  consentimentoExpiraEm?: string | null;
  consentimentoExpirandoEmBreve: boolean;
  ultimaSincronizacaoEm?: string | null;
  ultimoErroCodigo?: string | null;
  ultimoErroMensagem?: string | null;
  sincronizacaoAutomatica: boolean;
  totalVinculos: number;
  vinculosPendentes: number;
}

export interface ContaExternaVinculo {
  id: number;
  conexaoId: number;
  contaExternaId: string;
  tipo: TipoVinculoExterno;
  nomeExterno: string;
  mascaraNumero?: string | null;
  moeda: string;
  contaInternaId?: number | null;
  contaInternaNome?: string | null;
  cartaoInternoId?: number | null;
  cartaoInternoNome?: string | null;
  ignorar: boolean;
  ativo: boolean;
}

export interface SincronizacaoExecucao {
  id: number;
  conexaoId: number;
  inicioEm: string;
  fimEm?: string | null;
  status: StatusSyncExecucao;
  origem: OrigemSync;
  itensLidos: number;
  itensNovos: number;
  itensDuplicados: number;
  itensErro: number;
  codigoErro?: string | null;
  mensagemErro?: string | null;
}

export interface CriarConexaoPayload {
  provedor?: string;
  itemIdExterno: string;
  dataCorteInicial?: string;
  sincronizacaoAutomatica?: boolean;
}

export interface AtualizarVinculoPayload {
  contaInternaId?: number | null;
  cartaoInternoId?: number | null;
  ignorar?: boolean;
}
