import { api } from "@/lib/axios";
import { ApiResponse } from "@/types";
import {
  AtualizarVinculoPayload,
  ConexaoExterna,
  ContaExternaVinculo,
  CriarConexaoPayload,
  PluggyStatusAmbiente,
  SincronizacaoExecucao,
} from "../types";

export const conexoesService = {
  async statusAmbiente(): Promise<PluggyStatusAmbiente> {
    const { data } = await api.get<ApiResponse<PluggyStatusAmbiente>>(
      "/conexoes/status-ambiente"
    );
    return (
      data.data ?? {
        credenciaisConfiguradas: false,
        modoOperacao: "AGUARDANDO_ENV",
      }
    );
  },

  async listar(): Promise<ConexaoExterna[]> {
    const { data } = await api.get<ApiResponse<ConexaoExterna[]>>("/conexoes");
    return data.data ?? [];
  },

  async criar(payload: CriarConexaoPayload): Promise<ConexaoExterna> {
    const { data } = await api.post<ApiResponse<ConexaoExterna>>("/conexoes", payload);
    return data.data!;
  },

  async revogar(id: number): Promise<void> {
    await api.delete(`/conexoes/${id}`);
  },

  async sincronizar(id: number, janelaDias?: number): Promise<SincronizacaoExecucao> {
    const { data } = await api.post<ApiResponse<SincronizacaoExecucao>>(
      `/conexoes/${id}/sincronizar`,
      janelaDias ? { janelaDias } : {}
    );
    return data.data!;
  },

  async listarExecucoes(id: number): Promise<SincronizacaoExecucao[]> {
    const { data } = await api.get<ApiResponse<SincronizacaoExecucao[]>>(
      `/conexoes/${id}/execucoes`,
      { params: { page: 0, size: 20 } }
    );
    return data.data ?? [];
  },

  async listarVinculos(id: number): Promise<ContaExternaVinculo[]> {
    const { data } = await api.get<ApiResponse<ContaExternaVinculo[]>>(
      `/conexoes/${id}/vinculos`
    );
    return data.data ?? [];
  },

  async atualizarVinculo(
    conexaoId: number,
    vinculoId: number,
    payload: AtualizarVinculoPayload
  ): Promise<ContaExternaVinculo> {
    const { data } = await api.put<ApiResponse<ContaExternaVinculo>>(
      `/conexoes/${conexaoId}/vinculos/${vinculoId}`,
      payload
    );
    return data.data!;
  },
};
