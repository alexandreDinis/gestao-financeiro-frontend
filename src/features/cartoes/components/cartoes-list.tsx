"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit2,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CARTOES_QUERY_KEY,
  FATURAS_QUERY_KEY,
  useCartoesQuery,
} from "../hooks/use-cartoes-query";
import { useDeletarCartaoMutation } from "../hooks/use-cartoes-mutation";
import { CartaoFormDialog } from "./cartao-form-dialog";
import { FaturaXrayPanel } from "./fatura-xray-panel";
import { CartaoCredito } from "../types";
import { TransacaoFormDialog } from "@/app/lancamentos/components/transacao-form-dialog";
import { usePrivacy } from "@/hooks/use-privacy";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency as rawFormatCurrency } from "@/lib/utils";

function CartaoCard({
  cartao,
  isSelected,
  onSelect,
  onEdit,
  formatMoney,
}: {
  cartao: CartaoCredito;
  isSelected: boolean;
  onSelect: () => void;
  onEdit: (c: CartaoCredito) => void;
  formatMoney: (v: number) => string;
}) {
  const deletarMut = useDeletarCartaoMutation();

  const percentual =
    cartao.limiteTotal > 0
      ? Math.min((cartao.utilizado / cartao.limiteTotal) * 100, 100)
      : 0;

  const progressColor =
    percentual >= 80
      ? "bg-red-500"
      : percentual >= 50
      ? "bg-amber-400"
      : "bg-emerald-400";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "rounded-2xl p-5 border transition-all duration-200 relative group cursor-pointer text-left",
        "bg-gradient-to-br from-zinc-900/95 via-zinc-950/95 to-black",
        isSelected
          ? "border-white/55 shadow-[0_0_0_1px_rgba(255,255,255,0.22),0_16px_36px_rgba(0,0,0,0.6)]"
          : "border-border/55 hover:border-white/25 hover:-translate-y-0.5"
      )}
    >
      {/* Topo: Bandeira + Conta + Ações */}
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-extrabold text-foreground tracking-tight truncate">
              {cartao.bandeira}
            </h3>
            {isSelected && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                Selecionado
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {cartao.contaNome}
          </p>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(cartao)}
            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-white/10"
            title="Editar cartão"
          >
            <Edit2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (confirm(`Deseja realmente excluir o cartão ${cartao.bandeira}?`)) {
                deletarMut.mutate(cartao.id);
              }
            }}
            className="h-7 w-7 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
            title="Excluir cartão"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Limite Disponível + Barra */}
      <div className="space-y-2.5">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Limite Disponível
            </p>
            <p className="text-2xl font-black tabular-nums text-foreground mt-0.5">
              {formatMoney(cartao.disponivel)}
            </p>
          </div>
          <div className="text-right">
            <span
              className={cn(
                "inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold tabular-nums",
                percentual >= 80
                  ? "border-red-500/30 bg-red-500/10 text-red-400"
                  : percentual >= 50
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              )}
            >
              {percentual.toFixed(0)}% usado
            </span>
            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              de {formatMoney(cartao.limiteTotal)}
            </p>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all duration-500", progressColor)}
            style={{ width: `${percentual}%` }}
          />
        </div>

        {percentual >= 80 && (
          <div className="flex items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Uso acima de 80% do limite total.</span>
          </div>
        )}
      </div>

      {/* Fatura Aberta vs Fechada */}
      <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3.5 border-t border-border/40">
        <div className="rounded-xl border border-border/40 bg-white/[0.03] px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3 w-3 text-blue-400" />
            Fatura Aberta
          </p>
          <p className="text-sm font-extrabold tabular-nums text-blue-300 mt-0.5">
            {formatMoney(cartao.valorFaturaAberta)}
          </p>
        </div>
        <div className="rounded-xl border border-border/40 bg-white/[0.03] px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            {cartao.valorFaturasFechadas > 0 ? (
              <AlertTriangle className="h-3 w-3 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            )}
            Fechada a Pagar
          </p>
          <p
            className={cn(
              "text-sm font-extrabold tabular-nums mt-0.5",
              cartao.valorFaturasFechadas > 0 ? "text-amber-300" : "text-emerald-400"
            )}
          >
            {formatMoney(cartao.valorFaturasFechadas)}
          </p>
        </div>
      </div>

      {/* Ciclo de Fechamento + Melhor Dia */}
      <div className="mt-3.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          Fecha dia <strong className="text-foreground">{cartao.diaFechamento}</strong> ·
          Vence dia <strong className="text-foreground">{cartao.diaVencimento}</strong>
        </span>
        <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
          Melhor dia {cartao.melhorDiaCompra}
        </span>
      </div>
    </div>
  );
}

export function CartoesList() {
  const queryClient = useQueryClient();
  const { privacyMode } = usePrivacy();
  const { data: cartoes = [], isLoading } = useCartoesQuery();

  const [selectedCardId, setSelectedCardId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [cartaoEdit, setCartaoEdit] = useState<CartaoCredito | undefined>(undefined);
  const [isNewPurchaseOpen, setIsNewPurchaseOpen] = useState(false);

  const formatMoney = (value: number) =>
    privacyMode ? "R$ •••••" : rawFormatCurrency(value);

  // Seleciona automaticamente o primeiro cartão quando a lista carrega
  useEffect(() => {
    if (cartoes.length === 0) {
      setSelectedCardId(null);
      return;
    }
    if (!selectedCardId || !cartoes.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(cartoes[0].id);
    }
  }, [cartoes, selectedCardId]);

  const selectedCard = useMemo(
    () => cartoes.find((c) => c.id === selectedCardId) || cartoes[0],
    [cartoes, selectedCardId]
  );

  // KPIs consolidados
  const kpis = useMemo(() => {
    const totalLimite = cartoes.reduce((acc, c) => acc + c.limiteTotal, 0);
    const totalUtilizado = cartoes.reduce((acc, c) => acc + c.utilizado, 0);
    const totalDisponivel = cartoes.reduce((acc, c) => acc + c.disponivel, 0);
    const totalFaturasAbertas = cartoes.reduce((acc, c) => acc + c.valorFaturaAberta, 0);
    const totalFaturasFechadas = cartoes.reduce(
      (acc, c) => acc + c.valorFaturasFechadas,
      0
    );
    const percentualGeral =
      totalLimite > 0 ? Math.min(100, (totalUtilizado / totalLimite) * 100) : 0;

    const minDiasParaFechar =
      cartoes.length > 0 ? Math.min(...cartoes.map((c) => c.diasParaFechar)) : 0;

    // Melhor cartão hoje: maior prazo até fechamento entre cartões com limite disponível > 0
    const comLimite = cartoes.filter((c) => c.disponivel > 0);
    const candidatos = comLimite.length > 0 ? comLimite : cartoes;
    const melhorCartao =
      candidatos.length > 0
        ? [...candidatos].sort((a, b) => b.diasParaFechar - a.diasParaFechar)[0]
        : null;

    return {
      totalLimite,
      totalUtilizado,
      totalDisponivel,
      totalFaturasAbertas,
      totalFaturasFechadas,
      percentualGeral,
      minDiasParaFechar,
      melhorCartao,
    };
  }, [cartoes]);

  const handleOpenNew = () => {
    setCartaoEdit(undefined);
    setFormOpen(true);
  };

  const handleOpenEdit = (c: CartaoCredito) => {
    setCartaoEdit(c);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Limpo + Ações Diretas */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <CreditCard className="h-7 w-7 text-foreground/85" />
            Cartões de Crédito
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Limites, melhor dia de compra, faturas futuras e composição dos seus gastos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsNewPurchaseOpen(true)}
            className="h-10 border-border/60 bg-black/40 text-xs font-semibold gap-1.5 px-3.5"
          >
            <ShoppingBag className="h-4 w-4" />
            Lançar Compra
          </Button>
          <Button
            size="sm"
            onClick={handleOpenNew}
            className="h-10 bg-primary text-primary-foreground hover:bg-primary/90 font-bold gap-1.5 px-3.5"
          >
            <Plus className="h-4 w-4" />
            Novo Cartão
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="glass-panel rounded-2xl border border-border/40 py-20 text-center text-sm text-muted-foreground">
          Carregando cartões de crédito...
        </div>
      ) : cartoes.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-border/40 py-16 px-4 text-center">
          <CreditCard className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
          <h3 className="text-lg font-bold text-foreground mb-1">
            Nenhum cartão cadastrado
          </h3>
          <p className="text-sm text-muted-foreground mb-5">
            Adicione seu primeiro cartão de crédito para acompanhar limites e faturas.
          </p>
          <Button
            onClick={handleOpenNew}
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Adicionar Cartão
          </Button>
        </div>
      ) : (
        <>
          {/* Faixa de 4 KPIs Consolidados */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* KPI 1: Limite Global */}
            <div className="glass-panel rounded-xl border border-border/50 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Limite Global Livre
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10.5px] font-bold tabular-nums",
                    kpis.percentualGeral >= 80
                      ? "border-red-500/30 bg-red-500/10 text-red-400"
                      : kpis.percentualGeral >= 50
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  )}
                >
                  {kpis.percentualGeral.toFixed(0)}% usado
                </span>
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-foreground">
                {formatMoney(kpis.totalDisponivel)}
              </p>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mt-2.5">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    kpis.percentualGeral >= 80
                      ? "bg-red-500"
                      : kpis.percentualGeral >= 50
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                  )}
                  style={{ width: `${kpis.percentualGeral}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1.5 tabular-nums">
                <span>Usado: {formatMoney(kpis.totalUtilizado)}</span>
                <span>Total: {formatMoney(kpis.totalLimite)}</span>
              </div>
            </div>

            {/* KPI 2: Faturas Abertas */}
            <div className="glass-panel rounded-xl border border-blue-500/20 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Faturas Abertas
                </span>
                <span className="rounded-full border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[10.5px] font-bold text-blue-300">
                  Ciclo atual
                </span>
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-blue-300">
                {formatMoney(kpis.totalFaturasAbertas)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-2 flex items-center justify-between">
                <span>Acumulado no ciclo</span>
                <span className="font-semibold text-foreground/80">
                  Próx. fecha em {kpis.minDiasParaFechar}d
                </span>
              </p>
            </div>

            {/* KPI 3: Faturas Fechadas */}
            <Link
              href="/contas"
              className="glass-panel rounded-xl border border-amber-500/20 p-4 transition-all hover:border-amber-500/45 block"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Faturas Fechadas
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                    kpis.totalFaturasFechadas > 0
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  )}
                >
                  {kpis.totalFaturasFechadas > 0 ? "A pagar" : "Em dia"}
                </span>
              </div>
              <p
                className={cn(
                  "text-2xl font-extrabold tabular-nums",
                  kpis.totalFaturasFechadas > 0 ? "text-amber-300" : "text-emerald-400"
                )}
              >
                {formatMoney(kpis.totalFaturasFechadas)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-2 flex items-center justify-between">
                <span>Pendentes de pagamento</span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-foreground">
                  Contas a Pagar
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </p>
            </Link>

            {/* KPI 4: Melhor Cartão Hoje */}
            <div className="glass-panel rounded-xl border border-emerald-500/25 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  Melhor Cartão Hoje
                </span>
                <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300">
                  Mais prazo
                </span>
              </div>
              <p className="text-lg font-extrabold text-emerald-300 truncate">
                {kpis.melhorCartao ? kpis.melhorCartao.bandeira : "-"}
              </p>
              {kpis.melhorCartao && (
                <p className="text-[11px] text-muted-foreground mt-2 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {kpis.melhorCartao.contaNome} · Fecha em{" "}
                    {kpis.melhorCartao.diasParaFechar}d
                  </span>
                  <strong className="text-foreground tabular-nums whitespace-nowrap">
                    {formatMoney(kpis.melhorCartao.disponivel)}
                  </strong>
                </p>
              )}
            </div>
          </div>

          {/* Grid de Cartões Selecionáveis */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Meus Cartões ({cartoes.length}) — clique para abrir o Raio-X abaixo
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {cartoes.map((cartao) => (
                <CartaoCard
                  key={cartao.id}
                  cartao={cartao}
                  isSelected={selectedCard?.id === cartao.id}
                  onSelect={() => setSelectedCardId(cartao.id)}
                  onEdit={handleOpenEdit}
                  formatMoney={formatMoney}
                />
              ))}
            </div>
          </div>

          {/* Raio-X Inline de Faturas do Cartão Selecionado */}
          {selectedCard && <FaturaXrayPanel cartao={selectedCard} />}
        </>
      )}

      {/* Dialog de Novo / Editar Cartão */}
      {formOpen && (
        <CartaoFormDialog
          open={formOpen}
          onOpenChange={(val) => {
            if (!val) setTimeout(() => setCartaoEdit(undefined), 300);
            setFormOpen(val);
          }}
          cartaoParaEditar={cartaoEdit}
        />
      )}

      {/* Dialog de Novo Lançamento / Compra no Cartão */}
      <TransacaoFormDialog
        open={isNewPurchaseOpen}
        onOpenChange={(isOpen) => {
          setIsNewPurchaseOpen(isOpen);
          if (!isOpen) {
            queryClient.invalidateQueries({ queryKey: [CARTOES_QUERY_KEY] });
            queryClient.invalidateQueries({ queryKey: [FATURAS_QUERY_KEY] });
          }
        }}
        defaultContaId={selectedCard?.contaId}
      />
    </div>
  );
}
