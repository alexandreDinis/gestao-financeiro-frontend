import { api } from "@/lib/axios";
import { ApiResponse } from "@/types";
import {
  AcaoStaging,
  AprovarItemPayload,
  AprovarLotePayload,
  AprovarLoteResponse,
  CaixaEntradaResumo,
  ImportacaoArquivoResponse,
  ItemImportado,
  RegraCategorizacao,
  RegraCategorizacaoPayload,
  StatusItemImportado,
} from "../types";

export const caixaEntradaService = {
  async listar(params: {
    status?: StatusItemImportado;
    acao?: AcaoStaging;
    contaId?: number;
    cartaoId?: number;
    busca?: string;
    page?: number;
    size?: number;
  }): Promise<{ items: ItemImportado[]; totalElements: number }> {
    const { data } = await api.get<ApiResponse<ItemImportado[]>>("/caixa-entrada", { params });
    return {
      items: data.data ?? [],
      totalElements: data.meta?.totalElements ?? (data.data?.length ?? 0),
    };
  },

  async resumo(): Promise<CaixaEntradaResumo> {
    const { data } = await api.get<ApiResponse<CaixaEntradaResumo>>("/caixa-entrada/resumo");
    return (
      data.data ?? {
        pendentes: 0,
        prontosParaAprovacao: 0,
        conciliacoesETransferencias: 0,
        aprovadosTotal: 0,
        ignoradosTotal: 0,
      }
    );
  },

  async importarArquivo(payload: {
    arquivo: File;
    contaId?: number;
    cartaoId?: number;
    dataCorte?: string;
  }): Promise<ImportacaoArquivoResponse> {
    const formData = new FormData();
    formData.append("arquivo", payload.arquivo);
    const params: Record<string, string | number> = {};
    if (payload.contaId) params.contaId = payload.contaId;
    if (payload.cartaoId) params.cartaoId = payload.cartaoId;
    if (payload.dataCorte) params.dataCorte = payload.dataCorte;

    const { data } = await api.post<ApiResponse<ImportacaoArquivoResponse>>(
      "/caixa-entrada/importar-arquivo",
      formData,
      {
        params,
        headers: { "Content-Type": "multipart/form-data" },
      }
    );
    return data.data!;
  },

  async aprovar(itemId: number, payload: AprovarItemPayload): Promise<ItemImportado> {
    const { data } = await api.post<ApiResponse<ItemImportado>>(
      `/caixa-entrada/${itemId}/aprovar`,
      payload
    );
    return data.data!;
  },

  async aprovarLote(payload: AprovarLotePayload): Promise<AprovarLoteResponse> {
    const { data } = await api.post<ApiResponse<AprovarLoteResponse>>(
      "/caixa-entrada/aprovar-lote",
      payload
    );
    return data.data!;
  },

  async ignorar(itemId: number): Promise<ItemImportado> {
    const { data } = await api.post<ApiResponse<ItemImportado>>(
      `/caixa-entrada/${itemId}/ignorar`
    );
    return data.data!;
  },

  async reprocessarSugestoes(): Promise<number> {
    const { data } = await api.post<ApiResponse<number>>(
      "/caixa-entrada/reprocessar-sugestoes"
    );
    return data.data ?? 0;
  },

  async listarRegras(): Promise<RegraCategorizacao[]> {
    const { data } = await api.get<ApiResponse<RegraCategorizacao[]>>("/regras-categorizacao");
    return data.data ?? [];
  },

  async criarRegra(payload: RegraCategorizacaoPayload): Promise<RegraCategorizacao> {
    const { data } = await api.post<ApiResponse<RegraCategorizacao>>(
      "/regras-categorizacao",
      payload
    );
    return data.data!;
  },

  async atualizarRegra(id: number, payload: RegraCategorizacaoPayload): Promise<RegraCategorizacao> {
    const { data } = await api.put<ApiResponse<RegraCategorizacao>>(
      `/regras-categorizacao/${id}`,
      payload
    );
    return data.data!;
  },

  async deletarRegra(id: number): Promise<void> {
    await api.delete(`/regras-categorizacao/${id}`);
  },
};
