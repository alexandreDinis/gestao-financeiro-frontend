"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TransacaoForm } from "./transacao-form";

interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: any;
  defaultContaId?: number;
}

export function TransacaoFormDialog({ open, onOpenChange, initialData, defaultContaId }: FormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel border-border/40 sm:max-w-[640px] overflow-y-auto max-h-[92vh]">
        <DialogHeader>
          <DialogTitle className="text-white text-xl flex items-center gap-2">
            {initialData?.id ? "Editar Lançamento" : "Novo Lançamento"}
          </DialogTitle>
          <DialogDescription>
            {initialData?.id
              ? "Atualize os detalhes do seu lançamento." 
              : "Fluxo rápido de extrato: use 'Salvar e Próximo' para lançar vários itens mantendo conta e data."}
          </DialogDescription>
        </DialogHeader>
        
        <div className="mt-2">
          <TransacaoForm 
            onSuccess={() => onOpenChange(false)} 
            initialData={initialData}
            defaultContaId={defaultContaId}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
