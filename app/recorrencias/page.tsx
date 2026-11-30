"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Repeat } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { RecorrenciaList } from "./components/recorrencia-list";
import { Button } from "@/components/ui/button";
import { TransacaoFormDialog } from "../lancamentos/components/transacao-form-dialog";

export default function RecorrenciasPage() {
  const queryClient = useQueryClient();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecorrencia, setEditingRecorrencia] = useState<any>(null);

  const handleCreateNew = () => {
    setEditingRecorrencia(null);
    setIsFormOpen(true);
  };

  const handleEdit = (recorrencia: any) => {
    setEditingRecorrencia(recorrencia);
    setIsFormOpen(true);
  };

  return (
    <AppLayout>
      <div className="space-y-6 pb-8 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
              <Repeat className="h-7 w-7 text-foreground/85" />
              Assinaturas & Contas Fixas
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Controle do seu custo fixo mensal, impacto anual e recorrências automáticas.
            </p>
          </div>

          <Button
            size="sm"
            onClick={handleCreateNew}
            className="h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-1.5 px-3.5"
          >
            <Plus className="h-4 w-4" />
            Nova Assinatura / Fixa
          </Button>
        </div>

        <RecorrenciaList onEdit={handleEdit} />

        <TransacaoFormDialog
          open={isFormOpen}
          onOpenChange={(open) => {
            setIsFormOpen(open);
            if (!open) {
              queryClient.invalidateQueries({ queryKey: ["recorrencias"] });
              queryClient.invalidateQueries({ queryKey: ["dashboard-v2"] });
            }
          }}
          initialData={editingRecorrencia}
        />
      </div>
    </AppLayout>
  );
}
