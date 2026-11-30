"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeftRight } from "lucide-react";

import { TransacoesFilters } from "./transacoes-filters";
import { TransacoesTable } from "./transacoes-table";
import { TransacaoFormDialog } from "./transacao-form-dialog";
import { ConciliacaoContasBar } from "./conciliacao-contas-bar";
import { api } from "@/lib/axios";
import { toast } from "@/lib/toast";

export function LancamentosContainer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTransacao, setEditingTransacao] = useState<any | null>(null);

  const handleSelectConta = (contaId?: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (contaId) {
      params.set("contaId", String(contaId));
    } else {
      params.delete("contaId");
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleOpenForm = () => {
    setEditingTransacao(null);
    setIsFormOpen(true);
  };

  const handleOpenFormFromDate = (dateStr: string, tipo?: "RECEITA" | "DESPESA") => {
    // Open creation modal with initial date pre-selected and type set
    setEditingTransacao({ data: dateStr, tipo });
    setIsFormOpen(true);
  };

  const handleEdit = async (t: any) => {
    // Parcela de cartão: carrega a compra original (valor total, nº de parcelas, data da compra)
    // para que a edição altere a MESMA compra em vez de usar os dados de uma parcela isolada.
    if (t?.origem === "PARCELA" && t?.transacaoId) {
      try {
        const { data } = await api.get(`/transacoes/${t.transacaoId}`);
        const compra = data.data;
        setEditingTransacao({
          id: compra.id,
          transacaoId: compra.id,
          descricao: compra.descricao,
          valor: compra.valor,
          tipo: compra.tipo,
          data: compra.data,
          categoriaId: compra.categoria?.id ?? t.categoriaId,
          contaId: compra.lancamentos?.[0]?.contaId ?? t.contaId,
          parcelas: compra.numeroParcelas || t.totalParcelas || 1,
          observacao: compra.observacao,
          status: compra.status,
        });
        setIsFormOpen(true);
        return;
      } catch (e) {
        console.error("Erro ao carregar compra para edição:", e);
        toast.error("Erro", "Não foi possível carregar a compra para edição.");
        return;
      }
    }
    setEditingTransacao(t);
    setIsFormOpen(true);
  };

  const handleOpenChange = (open: boolean) => {
    setIsFormOpen(open);
    if (!open) setEditingTransacao(null);
  };

  // Page state for pagination
  const [page, setPage] = useState(0);
  const pageSize = 50;

  // Reset page when filters change (URL params)
  const filterKey = searchParams.toString();
  useEffect(() => {
    setPage(0);
  }, [filterKey]);

  // Parse filters from URL — use filterKey as dependency to ensure recomputation
  const filters = useMemo(() => ({
    mes: searchParams.get("mes") ? Number(searchParams.get("mes")) : new Date().getMonth() + 1,
    ano: searchParams.get("ano") ? Number(searchParams.get("ano")) : new Date().getFullYear(),
    busca: searchParams.get("busca") || undefined,
    tipo: searchParams.get("tipo") || undefined,
    status: searchParams.get("status") || undefined,
    tipoDespesa: searchParams.get("tipoDespesa") || undefined,
    origem: searchParams.get("origem") || undefined,
    categoriaId: searchParams.get("categoriaId") ? Number(searchParams.get("categoriaId")) : undefined,
    contaId: searchParams.get("contaId") ? Number(searchParams.get("contaId")) : undefined,
    ordem: (searchParams.get("ordem") === "asc" ? "asc" : "desc") as "asc" | "desc",
    page,
    size: pageSize,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [filterKey, page, pageSize]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white mb-1">Transações / Extrato</h1>
          <p className="text-muted-foreground flex items-center gap-2">
            <ArrowLeftRight size={18} className="text-primary" />
            Gerencie suas receitas, despesas e transferências
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            onClick={handleOpenForm}
            className="bg-primary/90 hover:bg-primary text-primary-foreground shadow-[0_0_20px_rgba(255,255,255,0.16)] transition-all duration-300"
          >
            <Plus size={18} />
            Novo Lançamento
          </Button>
        </div>
      </div>

      <ConciliacaoContasBar
        selectedContaId={filters.contaId}
        onSelectConta={handleSelectConta}
      />

      <TransacoesFilters currentFilters={filters} />
      
      <TransacoesTable
        filters={filters}
        onEdit={handleEdit}
        page={page}
        onPageChange={setPage}
        onSelectConta={handleSelectConta}
      />

      <TransacaoFormDialog 
        open={isFormOpen} 
        onOpenChange={handleOpenChange} 
        initialData={editingTransacao}
        defaultContaId={filters.contaId}
      />
    </div>
  );
}
