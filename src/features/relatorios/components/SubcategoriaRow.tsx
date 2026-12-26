"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/utils";
import type { SubcategoriaRelatorio } from "@/types";
import { TransacaoItem } from "./TransacaoItem";
import { ChevronDown, ChevronRight } from "lucide-react";

interface SubcategoriaRowProps {
  subcategoria: SubcategoriaRelatorio;
}

export function SubcategoriaRow({ subcategoria }: SubcategoriaRowProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="ml-6 border-l-2 border-border/20 pl-4">
      {/* Subcategory header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between py-3 px-2.5 rounded-lg hover:bg-white/[0.04] transition-all duration-200 group"
        id={`subcategoria-${subcategoria.subcategoriaId}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center text-foreground/70">
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </div>
          {subcategoria.cor && (
            <div
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: subcategoria.cor }}
            />
          )}
          <span className="text-[15px] font-semibold text-foreground truncate">
            {subcategoria.nome}
          </span>
          <span className="text-sm text-muted-foreground shrink-0">
            ({subcategoria.transacoes.length} {subcategoria.transacoes.length === 1 ? "item" : "itens"})
          </span>
        </div>

        <div className="flex items-center gap-4 shrink-0 ml-3">
          <span className="text-sm font-mono font-medium text-foreground/80 tabular-nums px-2.5 py-0.5 rounded-full bg-white/8 border border-white/15">
            {subcategoria.percentual.toFixed(1)}%
          </span>
          <span className="text-base font-bold text-foreground tabular-nums min-w-[116px] text-right">
            {formatCurrency(subcategoria.totalSubcategoria)}
          </span>
        </div>
      </button>

      {/* Transactions list */}
      {expanded && (
        <div className="mt-1.5 mb-2.5 ml-5 space-y-1 animate-in slide-in-from-top-2 duration-200">
          {subcategoria.transacoes.map((tx) => (
            <TransacaoItem key={tx.id} transacao={tx} />
          ))}
        </div>
      )}
    </div>
  );
}
