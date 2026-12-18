"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { investimentosService } from "../services/investimentos.service";

export function useInvestimentosResumo() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["investimentos-resumo", tenantId],
    queryFn: () => investimentosService.resumo(),
    enabled: !!user,
  });
}

export function useInvestimentosAtivos() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["investimentos-ativos", tenantId],
    queryFn: () => investimentosService.listarAtivos(),
    enabled: !!user,
  });
}

export function useInvestimentosPosicoes() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["investimentos-posicoes", tenantId],
    queryFn: () => investimentosService.listarPosicoes(),
    enabled: !!user,
  });
}

export function useInvestimentosMovimentacoes() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["investimentos-movimentacoes", tenantId],
    queryFn: () => investimentosService.listarMovimentacoes(),
    enabled: !!user,
  });
}

export function useInvestimentosMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["investimentos-resumo"] });
    queryClient.invalidateQueries({ queryKey: ["investimentos-ativos"] });
    queryClient.invalidateQueries({ queryKey: ["investimentos-posicoes"] });
    queryClient.invalidateQueries({ queryKey: ["investimentos-movimentacoes"] });
  };

  const criarAtivo = useMutation({
    mutationFn: investimentosService.criarAtivo,
    onSuccess: (a) => {
      invalidateAll();
      toast.success(`Ativo "${a.codigo}" cadastrado!`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao cadastrar ativo.");
    },
  });

  const registrarMovimentacao = useMutation({
    mutationFn: investimentosService.registrarMovimentacao,
    onSuccess: () => {
      invalidateAll();
      toast.success("Movimentação registrada e preço médio recalculado!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao registrar movimentação.");
    },
  });

  const atualizarCotacao = useMutation({
    mutationFn: ({
      ativoId,
      contaInvestimentoId,
      precoAtual,
      valorBrutoAtual,
    }: {
      ativoId: number;
      contaInvestimentoId: number;
      precoAtual?: number;
      valorBrutoAtual?: number;
    }) =>
      investimentosService.atualizarCotacao(ativoId, {
        contaInvestimentoId,
        precoAtual,
        valorBrutoAtual,
      }),
    onSuccess: () => {
      invalidateAll();
      toast.success("Cotação atualizada (snapshot histórico salvo)!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao atualizar cotação.");
    },
  });

  return { criarAtivo, registrarMovimentacao, atualizarCotacao };
}
