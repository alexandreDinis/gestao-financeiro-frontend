import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import { useAuth } from "@/hooks/use-auth";

export interface EstimativaPorCategoria {
  categoriaId: number;
  nome: string;
  media: number;
}

export interface EstimativaVariavel {
  valor: number;
  minimo: number;
  maximo: number;
  mesesConsiderados: number;
  porCategoria: EstimativaPorCategoria[];
}

export interface AjusteManual {
  entrada: number;
  saida: number;
}

export interface ItemPrevisaoDetalhamento {
  descricao: string;
  valor: number;
  tipo: string;
}

export interface MarcoPrevisao {
  mes: string;
  titulo: string;
  valorMensalLiberado: number;
  tipo: "DIVIDA" | "CARTAO" | string;
}

export interface PrevisaoMesResponse {
  mes: string;
  mesParcial: boolean;
  diasRestantesMes: number;
  saldoInicial: number;
  receitasFixas: number;
  detalhamentoReceitasFixas?: ItemPrevisaoDetalhamento[];
  estimativaReceitaVariavel: EstimativaVariavel;
  despesasFixas: number;
  detalhamentoDespesasFixas?: ItemPrevisaoDetalhamento[];
  despesasCartaoParcelado: number;
  detalhamentoCartaoParcelado?: ItemPrevisaoDetalhamento[];
  estimativaVariavel: EstimativaVariavel;
  totalDespesasEstimadas?: number;
  ajusteManual: AjusteManual;
  saldoFinal: number;
}

export interface RelatorioPrevisaoResponse {
  saldoAtual: number;
  meses: PrevisaoMesResponse[];
  marcos: MarcoPrevisao[];
}

export interface PrevisaoAjusteRequest {
  mes: number;
  ano: number;
  ajusteEntrada?: number;
  ajusteSaida?: number;
}

export function usePrevisaoCaixa(meses: number = 12) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["previsao-caixa", user?.tenantId, meses],
    queryFn: async () => {
      const response = await api.get<RelatorioPrevisaoResponse>(`/previsao?meses=${meses}`);
      return response.data;
    },
    enabled: !!user,
  });
}

export function useSalvarAjustePrevisao() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: PrevisaoAjusteRequest) => {
      await api.post("/previsao/ajustes", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["previsao-caixa"] });
    },
  });
}

export function useLimparAjustesPrevisao() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await api.delete("/previsao/ajustes");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["previsao-caixa"] });
    },
  });
}
