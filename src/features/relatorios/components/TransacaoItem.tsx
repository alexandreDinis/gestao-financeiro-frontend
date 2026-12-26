"use client";

import { formatCurrency } from "@/lib/utils";
import type { TransacaoRelatorio } from "@/types";
import { Calendar, CreditCard } from "lucide-react";

interface TransacaoItemProps {
  transacao: TransacaoRelatorio;
}

export function TransacaoItem({ transacao }: TransacaoItemProps) {
  const dataFormatada = new Date(transacao.data + "T00:00:00").toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });

  const isCartao = transacao.origem === "CARTAO";

  return (
    <div className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-white/[0.04] transition-colors duration-150 group">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-muted-foreground text-sm font-mono shrink-0">
          <Calendar size={14} className="opacity-70" />
          <span>{dataFormatada}</span>
        </div>
        <span className="text-[15px] text-foreground truncate">
          {transacao.descricao}
        </span>
        {isCartao && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 bg-violet-500/15 border border-violet-500/25 px-2 py-0.5 rounded-full shrink-0">
            <CreditCard size={12} />
            Cartão
          </span>
        )}
      </div>
      <span className="text-[15px] font-bold text-red-400 tabular-nums shrink-0 ml-4">
        {formatCurrency(transacao.valor)}
      </span>
    </div>
  );
}
