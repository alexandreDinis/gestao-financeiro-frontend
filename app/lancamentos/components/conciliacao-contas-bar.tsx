"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CreditCard, MapPin, Wallet } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/axios";
import { useAuth } from "@/hooks/use-auth";
import { usePrivacy } from "@/hooks/use-privacy";
import { ApiResponse, Conta, TIPO_CONTA_LABELS, TipoConta } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ConciliacaoPayload {
  contaId: number;
  dataUltimaConciliacao: string;
  notaUltimaConciliacao?: string;
}

export function useAtualizarConciliacaoMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      contaId,
      dataUltimaConciliacao,
      notaUltimaConciliacao,
    }: ConciliacaoPayload) => {
      const { data } = await api.patch<ApiResponse<Conta>>(
        `/contas/${contaId}/conciliacao`,
        {
          dataUltimaConciliacao,
          notaUltimaConciliacao: notaUltimaConciliacao?.trim() || null,
        }
      );
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contas"] });
    },
  });
}

function formatDateBr(dateStr?: string | null) {
  if (!dateStr) return "Nunca conferido";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function calcDaysSince(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const dt = new Date(dateStr + "T12:00:00");
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  return Math.max(0, Math.round((today.getTime() - dt.getTime()) / 86400000));
}

function fmtBRL(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
}

interface ConciliacaoContasBarProps {
  selectedContaId?: number;
  onSelectConta: (contaId?: number) => void;
}

export function ConciliacaoContasBar({
  selectedContaId,
  onSelectConta,
}: ConciliacaoContasBarProps) {
  const { user } = useAuth();
  const { privacyMode } = usePrivacy();
  const conciliarMutation = useAtualizarConciliacaoMutation();

  const [modalConta, setModalConta] = useState<Conta | null>(null);
  const [dataDraft, setDataDraft] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [notaDraft, setNotaDraft] = useState<string>("");

  const { data: contas, isLoading } = useQuery({
    queryKey: ["contas", user?.tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return data.data;
    },
    enabled: !!user,
  });

  const moneyClass = `tabular-nums transition-all duration-200 ${
    privacyMode ? "privacy-blur" : ""
  }`;

  const openModal = (conta: Conta) => {
    setModalConta(conta);
    setDataDraft(new Date().toISOString().split("T")[0]);
    setNotaDraft(conta.notaUltimaConciliacao || "");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalConta || !dataDraft) return;
    try {
      await conciliarMutation.mutateAsync({
        contaId: modalConta.id,
        dataUltimaConciliacao: dataDraft,
        notaUltimaConciliacao: notaDraft,
      });
      toast.success(
        `Checkpoint salvo em ${modalConta.nome} até ${formatDateBr(dataDraft)}!`
      );
      onSelectConta(modalConta.id);
      setModalConta(null);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Não foi possível salvar o ponto de conciliação."
      );
    }
  };

  if (isLoading || !contas || contas.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <MapPin size={14} className="text-emerald-400" />
          <span>Onde eu parei (Conciliação por Conta &amp; Cartão)</span>
        </div>
        {selectedContaId && (
          <button
            type="button"
            onClick={() => onSelectConta(undefined)}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
          >
            Mostrar todas as contas
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {contas.map((conta) => {
          const isSelected = selectedContaId === conta.id;
          const isCartao = conta.tipo === TipoConta.CARTAO_CREDITO;
          const days = calcDaysSince(conta.dataUltimaConciliacao);

          let statusLabel = "Sem ponto";
          let statusClass =
            "bg-rose-500/15 text-rose-300 border-rose-500/30";

          if (days !== null) {
            if (days === 0) {
              statusLabel = "Hoje ✓";
              statusClass =
                "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
            } else if (days <= 3) {
              statusLabel = `${days}d atrás`;
              statusClass =
                "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
            } else if (days <= 7) {
              statusLabel = `${days}d · revisar`;
              statusClass =
                "bg-amber-500/15 text-amber-300 border-amber-500/30";
            } else {
              statusLabel = `${days}d atrasado`;
              statusClass =
                "bg-rose-500/15 text-rose-300 border-rose-500/30";
            }
          }

          return (
            <div
              key={conta.id}
              onClick={() => onSelectConta(isSelected ? undefined : conta.id)}
              className={`glass-panel p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2.5 ${
                isSelected
                  ? "border-white/65 bg-white/[0.07] ring-1 ring-white/20"
                  : "border-white/10 hover:border-white/25 hover:bg-white/[0.03]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-foreground truncate">
                    {isCartao ? (
                      <CreditCard size={13} className="shrink-0 text-violet-300" />
                    ) : (
                      <Wallet size={13} className="shrink-0 text-emerald-400" />
                    )}
                    <span className="truncate">{conta.nome}</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {TIPO_CONTA_LABELS[conta.tipo] || conta.tipo}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${statusClass}`}
                >
                  {statusLabel}
                </span>
              </div>

              <div className="p-2 rounded-xl bg-black/40 border border-white/10 text-[11px]">
                <div className="font-semibold text-foreground">
                  {conta.dataUltimaConciliacao
                    ? `Conferido até ${formatDateBr(conta.dataUltimaConciliacao)}`
                    : "Nunca conciliado"}
                </div>
                <div
                  className="text-[10px] text-muted-foreground truncate mt-0.5"
                  title={conta.notaUltimaConciliacao || undefined}
                >
                  {conta.notaUltimaConciliacao ||
                    "Clique em 'Marcar ponto' ou 'Parar aqui' na tabela"}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 mt-auto pt-0.5">
                <span className={`text-xs font-bold text-foreground ${moneyClass}`}>
                  {isCartao ? "Saldo: " : ""}
                  {fmtBRL(conta.saldoAtual || 0)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openModal(conta);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                >
                  <Check size={12} />
                  Marcar ponto
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Marcar Ponto */}
      <Dialog open={!!modalConta} onOpenChange={(open) => !open && setModalConta(null)}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-[430px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin size={17} className="text-emerald-400" />
              Marcar onde parei — {modalConta?.nome}
            </DialogTitle>
            <DialogDescription>
              Pagamentos automáticos de /contas ou parcelas futuras nunca alteram esta data.
            </DialogDescription>
          </DialogHeader>

          {modalConta && (
            <form onSubmit={handleSave} className="space-y-4 mt-1">
              <div className="p-3.5 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">
                    {modalConta.tipo === TipoConta.CARTAO_CREDITO
                      ? "Saldo atual do cartão no sistema"
                      : "Saldo atual no sistema"}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    Confira com o app do banco antes de confirmar
                  </div>
                </div>
                <strong className={`text-base font-extrabold text-emerald-400 ${moneyClass}`}>
                  {fmtBRL(modalConta.saldoAtual || 0)}
                </strong>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Extrato conferido até qual data?</Label>
                <Input
                  type="date"
                  value={dataDraft}
                  onChange={(e) => setDataDraft(e.target.value)}
                  required
                  className="bg-black/45 border-white/15"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Lembrete rápido (opcional)</Label>
                <Input
                  type="text"
                  maxLength={255}
                  value={notaDraft}
                  onChange={(e) => setNotaDraft(e.target.value)}
                  placeholder="Ex: Último item: Mercado R$ 110,00"
                  className="bg-black/45 border-white/15"
                />
              </div>

              <DialogFooter className="pt-2 gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalConta(null)}
                  disabled={conciliarMutation.isPending}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={conciliarMutation.isPending || !dataDraft}
                  className="bg-primary text-primary-foreground hover:opacity-90 font-semibold"
                >
                  {conciliarMutation.isPending ? "Salvando..." : "Confirmar ponto"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
