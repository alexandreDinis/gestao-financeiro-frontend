"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { caixaEntradaService } from "../services/caixa-entrada.service";
import {
  AcaoStaging,
  AprovarItemPayload,
  AprovarLotePayload,
  RegraCategorizacaoPayload,
  StatusItemImportado,
} from "../types";

export function useCaixaEntradaResumo() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";

  return useQuery({
    queryKey: ["caixa-entrada-resumo", tenantId],
    queryFn: () => caixaEntradaService.resumo(),
    enabled: !!user,
    staleTime: 30_000,
  });
}

export function useCaixaEntradaList(filters: {
  status?: StatusItemImportado;
  acao?: AcaoStaging;
  contaId?: number;
  cartaoId?: number;
  busca?: string;
}) {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";

  return useQuery({
    queryKey: ["caixa-entrada", tenantId, filters],
    queryFn: () => caixaEntradaService.listar({ ...filters, page: 0, size: 80 }),
    enabled: !!user,
  });
}

export function useRegrasCategorizacao() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";

  return useQuery({
    queryKey: ["regras-categorizacao", tenantId],
    queryFn: () => caixaEntradaService.listarRegras(),
    enabled: !!user,
  });
}

export function useCaixaEntradaMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["caixa-entrada"] });
    queryClient.invalidateQueries({ queryKey: ["caixa-entrada-resumo"] });
    queryClient.invalidateQueries({ queryKey: ["regras-categorizacao"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-v2"] });
    queryClient.invalidateQueries({ queryKey: ["transacoes"] });
    queryClient.invalidateQueries({ queryKey: ["contas"] });
    queryClient.invalidateQueries({ queryKey: ["cartoes"] });
    queryClient.invalidateQueries({ queryKey: ["dividas"] });
    queryClient.invalidateQueries({ queryKey: ["ultima-transacao"] });
  };

  const importarArquivo = useMutation({
    mutationFn: caixaEntradaService.importarArquivo,
    onSuccess: (res) => {
      invalidateAll();
      toast.success(
        `Importação ${res.provedor}: ${res.itensNovos} novo(s), ${res.itensDuplicados} duplicado(s) bloqueado(s).`
      );
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao importar arquivo.");
    },
  });

  const aprovar = useMutation({
    mutationFn: ({ itemId, payload }: { itemId: number; payload: AprovarItemPayload }) =>
      caixaEntradaService.aprovar(itemId, payload),
    onSuccess: () => {
      invalidateAll();
      toast.success("Item aprovado e conciliado no sistema!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao aprovar item.");
    },
  });

  const aprovarLote = useMutation({
    mutationFn: (payload: AprovarLotePayload) => caixaEntradaService.aprovarLote(payload),
    onSuccess: (res) => {
      invalidateAll();
      if (res.totalErros > 0) {
        toast.warning(
          `Lote concluído: ${res.totalAprovados} aprovado(s) e ${res.totalErros} com pendência.`
        );
      } else {
        toast.success(`${res.totalAprovados} item(ns) aprovado(s) em lote!`);
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro na aprovação em lote.");
    },
  });

  const ignorar = useMutation({
    mutationFn: (itemId: number) => caixaEntradaService.ignorar(itemId),
    onSuccess: () => {
      invalidateAll();
      toast.success("Item ignorado (mantido na trava anti-duplicidade).");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao ignorar item.");
    },
  });

  const reprocessarSugestoes = useMutation({
    mutationFn: () => caixaEntradaService.reprocessarSugestoes(),
    onSuccess: (count) => {
      invalidateAll();
      toast.success(`Sugestões reavaliadas! ${count} item(ns) com sugestão ou conciliação pronta.`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao reprocessar sugestões.");
    },
  });

  const criarRegra = useMutation({
    mutationFn: (payload: RegraCategorizacaoPayload) => caixaEntradaService.criarRegra(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["regras-categorizacao"] });
      toast.success("Regra de categorização criada!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao criar regra.");
    },
  });

  const atualizarRegra = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: RegraCategorizacaoPayload }) =>
      caixaEntradaService.atualizarRegra(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["regras-categorizacao"] });
      toast.success("Regra atualizada!");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao atualizar regra.");
    },
  });

  const deletarRegra = useMutation({
    mutationFn: (id: number) => caixaEntradaService.deletarRegra(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["regras-categorizacao"] });
      toast.success("Regra removida.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.errors?.[0]?.message || "Erro ao remover regra.");
    },
  });

  return {
    importarArquivo,
    aprovar,
    aprovarLote,
    ignorar,
    reprocessarSugestoes,
    criarRegra,
    atualizarRegra,
    deletarRegra,
  };
}
