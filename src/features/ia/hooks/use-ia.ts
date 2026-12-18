"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { iaService } from "../services/ia.service";

export function useIaConfig() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["ia-config", tenantId],
    queryFn: () => iaService.obterConfig(),
    enabled: !!user,
  });
}

export function useIaHistorico() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["ia-historico", tenantId],
    queryFn: () => iaService.listarHistorico(),
    enabled: !!user,
  });
}

export function useTokensAssistente() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["tokens-assistente", tenantId],
    queryFn: () => iaService.listarTokensAssistente(),
    enabled: !!user,
  });
}

export function useIaMutations() {
  const queryClient = useQueryClient();

  const salvarConfig = useMutation({
    mutationFn: iaService.salvarConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ia-config"] });
      toast.success("Configuração de IA salva com segurança!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao salvar configuração de IA.");
    },
  });

  const gerarAnalise = useMutation({
    mutationFn: iaService.gerarAnalise,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ia-historico"] });
      queryClient.invalidateQueries({ queryKey: ["ia-config"] });
      toast.success("Análise gerada com dados agregados!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao gerar análise de IA.");
    },
  });

  const deletarAnalise = useMutation({
    mutationFn: iaService.deletarAnalise,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ia-historico"] });
      toast.success("Análise removida do histórico.");
    },
  });

  const criarToken = useMutation({
    mutationFn: iaService.criarTokenAssistente,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tokens-assistente"] });
      toast.success("Token revogável do Sete gerado! Copie agora (exibido uma única vez).");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao gerar token.");
    },
  });

  const revogarToken = useMutation({
    mutationFn: iaService.revogarTokenAssistente,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tokens-assistente"] });
      toast.success("Token revogado imediatamente!");
    },
  });

  return { salvarConfig, gerarAnalise, deletarAnalise, criarToken, revogarToken };
}
