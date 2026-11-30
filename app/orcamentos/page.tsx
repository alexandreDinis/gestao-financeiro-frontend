"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import { addMonths, format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AppLayout } from "@/components/layout/AppLayout";
import { OrcamentosList } from "@/features/orcamentos/components/orcamentos-list";
import { Button } from "@/components/ui/button";

export default function OrcamentosPage() {
  const [currentDate, setCurrentDate] = useState(new Date());

  const today = new Date();
  const mesAtual = currentDate.getMonth() + 1;
  const anoAtual = currentDate.getFullYear();
  const isCurrentMonth =
    mesAtual === today.getMonth() + 1 && anoAtual === today.getFullYear();

  const handlePrevMonth = () => setCurrentDate((prev) => subMonths(prev, 1));
  const handleNextMonth = () => setCurrentDate((prev) => addMonths(prev, 1));
  const handleGoToday = () => setCurrentDate(new Date());

  return (
    <AppLayout>
      <div className="space-y-6 pb-8 animate-fade-in">
        {/* Header com Navegação de Meses */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
              <Target className="h-7 w-7 text-foreground/85" />
              Metas e Orçamentos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Tetos de gastos por categoria, ritmo de consumo do mês e saldo diário disponível.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-border/50 bg-black/40 p-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={handlePrevMonth}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                title="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <span className="min-w-[136px] text-center text-sm font-bold text-foreground capitalize">
                {format(currentDate, "MMMM yyyy", { locale: ptBR })}
              </span>

              <Button
                variant="ghost"
                size="icon"
                onClick={handleNextMonth}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                title="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {!isCurrentMonth && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleGoToday}
                className="h-10 border-border/50 bg-black/40 text-xs font-semibold"
              >
                Hoje
              </Button>
            )}
          </div>
        </div>

        {/* Módulo Principal */}
        <OrcamentosList mes={mesAtual} ano={anoAtual} />
      </div>
    </AppLayout>
  );
}
