import { api } from "@/lib/axios";
import { ApiResponse } from "@/types";
import {
  AnaliseIa,
  IaConfig,
  ProvedorIa,
  TipoAnaliseIa,
  TokenAssistenteCriado,
  TokenAssistenteResumo,
} from "../types";

export const iaService = {
  async obterConfig(): Promise<IaConfig> {
    const { data } = await api.get<ApiResponse<IaConfig>>("/ia/config");
    return data.data!;
  },

  async salvarConfig(payload: {
    provedor: ProvedorIa;
    modelo: string;
    baseUrl?: string;
    chaveEnvRef?: string;
    ativo?: boolean;
    limiteMensalChamadas?: number;
  }): Promise<IaConfig> {
    const { data } = await api.put<ApiResponse<IaConfig>>("/ia/config", payload);
    return data.data!;
  },

  async gerarAnalise(payload: {
    tipo: TipoAnaliseIa;
    referenciaPeriodo?: string;
    pergunta: string;
    provedorOverride?: ProvedorIa;
  }): Promise<AnaliseIa> {
    const { data } = await api.post<ApiResponse<AnaliseIa>>("/ia/analises", payload);
    return data.data!;
  },

  async listarHistorico(): Promise<AnaliseIa[]> {
    const { data } = await api.get<ApiResponse<AnaliseIa[]>>("/ia/analises", {
      params: { page: 0, size: 20 },
    });
    return data.data ?? [];
  },

  async deletarAnalise(id: number): Promise<void> {
    await api.delete(`/ia/analises/${id}`);
  },

  async listarTokensAssistente(): Promise<TokenAssistenteResumo[]> {
    const { data } = await api.get<ApiResponse<TokenAssistenteResumo[]>>(
      "/configuracoes/tokens-assistente"
    );
    return data.data ?? [];
  },

  async criarTokenAssistente(payload: {
    nome: string;
    escopos?: string[];
    diasValidade?: number;
  }): Promise<TokenAssistenteCriado> {
    const { data } = await api.post<ApiResponse<TokenAssistenteCriado>>(
      "/configuracoes/tokens-assistente",
      payload
    );
    return data.data!;
  },

  async revogarTokenAssistente(id: number): Promise<void> {
    await api.delete(`/configuracoes/tokens-assistente/${id}`);
  },
};
