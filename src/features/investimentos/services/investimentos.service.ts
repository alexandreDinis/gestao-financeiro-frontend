import { api } from "@/lib/axios";
import { ApiResponse } from "@/types";
import {
  AtivoInvestimento,
  ClasseAtivo,
  InvestimentoResumo,
  MovimentacaoInvestimento,
  PosicaoInvestimento,
  TipoMovimentacaoInvestimento,
} from "../types";

export const investimentosService = {
  async resumo(): Promise<InvestimentoResumo> {
    const { data } = await api.get<ApiResponse<InvestimentoResumo>>("/investimentos/resumo");
    return data.data!;
  },

  async listarAtivos(): Promise<AtivoInvestimento[]> {
    const { data } = await api.get<ApiResponse<AtivoInvestimento[]>>("/investimentos/ativos");
    return data.data ?? [];
  },

  async criarAtivo(payload: {
    codigo: string;
    nome: string;
    classe: ClasseAtivo;
    emissor?: string;
    indexador?: string;
    taxaContratada?: number;
    dataVencimento?: string;
    liquidez?: string;
  }): Promise<AtivoInvestimento> {
    const { data } = await api.post<ApiResponse<AtivoInvestimento>>(
      "/investimentos/ativos",
      payload
    );
    return data.data!;
  },

  async listarPosicoes(): Promise<PosicaoInvestimento[]> {
    const { data } = await api.get<ApiResponse<PosicaoInvestimento[]>>("/investimentos/posicoes");
    return data.data ?? [];
  },

  async atualizarCotacao(
    ativoId: number,
    payload: { contaInvestimentoId: number; precoAtual?: number; valorBrutoAtual?: number }
  ): Promise<PosicaoInvestimento> {
    const { data } = await api.put<ApiResponse<PosicaoInvestimento>>(
      `/investimentos/posicoes/${ativoId}/cotacao`,
      payload
    );
    return data.data!;
  },

  async listarMovimentacoes(): Promise<MovimentacaoInvestimento[]> {
    const { data } = await api.get<ApiResponse<MovimentacaoInvestimento[]>>(
      "/investimentos/movimentacoes"
    );
    return data.data ?? [];
  },

  async registrarMovimentacao(payload: {
    ativoId: number;
    contaInvestimentoId: number;
    tipo: TipoMovimentacaoInvestimento;
    data: string;
    quantidade?: number;
    precoUnitario?: number;
    valorTotal: number;
  }): Promise<MovimentacaoInvestimento> {
    const { data } = await api.post<ApiResponse<MovimentacaoInvestimento>>(
      "/investimentos/movimentacoes",
      payload
    );
    return data.data!;
  },
};
