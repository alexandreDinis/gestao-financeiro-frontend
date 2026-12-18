"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { conexoesService } from "../services/conexoes.service";
import { AtualizarVinculoPayload, CriarConexaoPayload } from "../types";

export function usePluggyStatusAmbiente() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["pluggy-status", tenantId],
    queryFn: () => conexoesService.statusAmbiente(),
    enabled: !!user,
    staleTime: 60_000,
  });
}

export function useConexoesList() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["conexoes", tenantId],
    queryFn: () => conexoesService.listar(),
    enabled: !!user,
  });
}

export function useConexaoVinculos(conexaoId: number | null) {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["conexao-vinculos", tenantId, conexaoId],
    queryFn: () => conexoesService.listarVinculos(conexaoId!),
    enabled: !!user && !!conexaoId,
  });
}

export function useConexaoExecucoes(conexaoId: number | null) {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  return useQuery({
    queryKey: ["conexao-execucoes", tenantId, conexaoId],
    queryFn: () => conexoesService.listarExecucoes(conexaoId!),
    enabled: !!user && !!conexaoId,
  });
}

export function useConexoesMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["conexoes"] });
    queryClient.invalidateQueries({ queryKey: ["conexao-vinculos"] });
    queryClient.invalidateQueries({ queryKey: ["conexao-execucoes"] });
    queryClient.invalidateQueries({ queryKey: ["caixa-entrada"] });
    queryClient.invalidateQueries({ queryKey: ["caixa-entrada-resumo"] });
  };

  const criar = useMutation({
    mutationFn: (payload: CriarConexaoPayload) => conexoesService.criar(payload),
    onSuccess: (c) => {
      invalidateAll();
      toast.success(
        `Conexão "${c.instituicaoNome}" cadastrada! Agora mapeie os vínculos das contas.`
      );
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao cadastrar conexão.");
    },
  });

  const revogar = useMutation({
    mutationFn: (id: number) => conexoesService.revogar(id),
    onSuccess: () => {
      invalidateAll();
      toast.success("Conexão revogada! Sync interrompida e histórico preservado.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao revogar conexão.");
    },
  });

  const sincronizar = useMutation({
    mutationFn: ({ id, janelaDias }: { id: number; janelaDias?: number }) =>
      conexoesService.sincronizar(id, janelaDias),
    onSuccess: (res) => {
      invalidateAll();
      toast.success(
        `Sync ${res.status}: ${res.itensNovos} novo(s), ${res.itensDuplicados} duplicado(s) bloqueado(s).`
      );
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao sincronizar conexão.");
    },
  });

  const atualizarVinculo = useMutation({
    mutationFn: ({
      conexaoId,
      vinculoId,
      payload,
    }: {
      conexaoId: number;
      vinculoId: number;
      payload: AtualizarVinculoPayload;
    }) => conexoesService.atualizarVinculo(conexaoId, vinculoId, payload),
    onSuccess: () => {
      invalidateAll();
      toast.success("Vínculo atualizado!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao atualizar vínculo.");
    },
  });

  return { criar, revogar, sincronizar, atualizarVinculo };
}
