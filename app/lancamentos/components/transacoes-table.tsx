"use client";

import { useTransacoes, usePagarTransacao, useCancelarTransacao, useDeleteTransacao, useTornarManualTransacao } from "@/hooks/use-transacoes";
import { ApiResponse, Conta, LancamentoResponse, StatusTransacao, TipoTransacao, OrigemLancamento } from "@/types";
import { statusColors, statusLabels, tipoTransacaoColors, tipoTransacaoLabels } from "@/lib/ui-mappers";
import { canDelete, canEdit } from "@/lib/rbac";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import { toast } from "sonner";
import { useAtualizarConciliacaoMutation } from "./conciliacao-contas-bar";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Edit, MoreVertical, CheckCircle, XCircle, Trash2, ArrowLeftRight, Clock, Building, Hand, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, MapPin } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TransacoesTableProps {
  filters: any;
  onEdit?: (t: LancamentoResponse) => void;
  page: number;
  onPageChange: (page: number) => void;
  onSelectConta?: (contaId?: number) => void;
}

export function TransacoesTable({ filters, onEdit, page, onPageChange, onSelectConta }: TransacoesTableProps) {
  const { data, isLoading, isError } = useTransacoes(filters);
  const { user } = useAuth();
  
  const pagarMutation = usePagarTransacao();
  const cancelarMutation = useCancelarTransacao();
  const deleteMutation = useDeleteTransacao();
  const tornarManualMutation = useTornarManualTransacao();
  const conciliarMutation = useAtualizarConciliacaoMutation();

  const { data: contas } = useQuery({
    queryKey: ["contas", user?.tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return data.data;
    },
    enabled: !!user,
  });

  const { contasById, contasByName } = useMemo(() => {
    const byId = new Map<number, Conta>();
    const byName = new Map<string, Conta>();
    (contas || []).forEach((c) => {
      byId.set(c.id, c);
      byName.set(c.nome.toLowerCase(), c);
    });
    return { contasById: byId, contasByName: byName };
  }, [contas]);

  const resolveConta = (t: LancamentoResponse): Conta | undefined => {
    const rawContaId = (t as any).contaId;
    if (rawContaId && contasById.has(Number(rawContaId))) {
      return contasById.get(Number(rawContaId));
    }
    if (t.conta) {
      return contasByName.get(t.conta.toLowerCase());
    }
    return undefined;
  };

  const selectedConta = filters?.contaId ? contasById.get(Number(filters.contaId)) : undefined;

  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);

  const transacoes = data?.data || [];
  const meta = data?.meta;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  };

  const handlePararAqui = async (t: LancamentoResponse) => {
    const contaObj = resolveConta(t);
    if (!contaObj) {
      toast.error("Este lançamento não possui conta vinculada.");
      return;
    }
    const nota = `Último: ${t.descricao} (${formatCurrency(t.valor)})`;
    try {
      await conciliarMutation.mutateAsync({
        contaId: contaObj.id,
        dataUltimaConciliacao: t.dataReferencia,
        notaUltimaConciliacao: nota,
      });
      const dataBr = t.dataReferencia.split("-").reverse().join("/");
      toast.success(`Ponto salvo em ${contaObj.nome}: ${dataBr} (${t.descricao})`);
      onSelectConta?.(contaObj.id);
    } catch {
      toast.error("Não foi possível salvar o ponto de conciliação.");
    }
  };

  const handlePagar = (id: number) => pagarMutation.mutate(id);
  const handleCancelar = (id: number) => cancelarMutation.mutate(id);
  const handleTornarManual = (id: number) => tornarManualMutation.mutate(id);
  const handleDelete = () => {
    if (deleteConfirmId) {
      deleteMutation.mutate(deleteConfirmId);
      setDeleteConfirmId(null);
    }
  };

  // State checks for Empty / Loading / Error
  if (isLoading) {
    return (
      <div className="glass-panel p-8 text-center rounded-lg border-border/40">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin shadow-[0_0_15px_rgba(var(--primary),0.5)]" />
          <p className="text-muted-foreground neon-text animate-pulse">Carregando transações...</p>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="glass-panel p-8 text-center rounded-lg border-red-500/30">
        <p className="text-red-400 font-medium">Erro ao carregar transações. Tente novamente.</p>
      </div>
    );
  }

  const isEmpty = transacoes.length === 0;

  // Row Renderer for the standard table
  const DesktopRow = ({ t }: { t: LancamentoResponse }) => {
    const contaTx = resolveConta(t);
    const isAfterCheck = Boolean(
      selectedConta?.dataUltimaConciliacao &&
        t.dataReferencia > selectedConta.dataUltimaConciliacao
    );
    const isExactPin = Boolean(
      contaTx?.dataUltimaConciliacao === t.dataReferencia &&
        contaTx?.notaUltimaConciliacao?.includes(t.descricao)
    );

    return (
    <TableRow key={`${t.origem}-${t.id}`} className={`border-border/20 transition-colors group hover:bg-white/5 ${isAfterCheck ? "bg-sky-500/[0.04]" : ""}`}>
      <TableCell className="text-muted-foreground whitespace-nowrap">
        {t.dataReferencia.split('-').reverse().join('/')}
      </TableCell>
      <TableCell className="font-medium text-white max-w-[240px] truncate" title={t.descricao}>
        <div className="flex items-center gap-2">
          <span className="truncate">{t.descricao}</span>
          {t.geradoAutomaticamente ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 flex items-center gap-1 shrink-0">
              ⚙️ Auto
            </span>
          ) : t.origem !== OrigemLancamento.PARCELA ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/25 shrink-0">
              Manual
            </span>
          ) : null}
          {t.tipoDespesa === 'FIXA' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
              Fixa
            </span>
          )}
          {t.tipoDespesa === 'VARIAVEL' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
              Variável
            </span>
          )}
          {t.origem === OrigemLancamento.PARCELA && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 flex items-center gap-1 shadow-[0_0_8px_rgba(var(--primary),0.2)]">
              💳 Parcela {t.numeroParcela}/{t.totalParcelas}
            </span>
          )}
        </div>
        {t.categoria && (
          <span className="block text-xs font-normal text-muted-foreground mt-0.5 truncate">
            {t.categoria}
          </span>
        )}
      </TableCell>
      <TableCell>
        <span className={`text-sm ${tipoTransacaoColors[t.tipo]}`}>
          {tipoTransacaoLabels[t.tipo]}
        </span>
      </TableCell>
      <TableCell>
         <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
            <Building size={14} className="opacity-50" />
            <span className="truncate max-w-[120px]">
              {t.conta || "Conta Padrão"}
            </span>
          </div>
      </TableCell>
      <TableCell>
        <Badge className={`text-xs ${statusColors[t.status]}`}>
          {statusLabels[t.status]}
        </Badge>
      </TableCell>
      <TableCell className={`text-right font-medium whitespace-nowrap ${t.tipo === TipoTransacao.DESPESA ? 'text-red-400' : t.tipo === TipoTransacao.RECEITA ? 'text-green-400' : 'text-blue-400'}`}>
        {t.tipo === TipoTransacao.DESPESA ? "-" : t.tipo === TipoTransacao.RECEITA ? "+" : ""}
        {formatCurrency(t.valor)}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1">
          {contaTx && (
            <button
              type="button"
              disabled={conciliarMutation.isPending}
              onClick={() => handlePararAqui(t)}
              title="Marcar que o extrato desta conta foi conferido até este lançamento"
              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md border transition-all ${
                isExactPin
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40 opacity-100"
                  : "bg-white/[0.03] text-muted-foreground border-white/10 hover:bg-emerald-500/15 hover:text-emerald-300 hover:border-emerald-500/40 md:opacity-0 md:group-hover:opacity-100"
              }`}
            >
              <MapPin size={11} />
              {isExactPin ? "Parou aqui" : "Parar aqui"}
            </button>
          )}
        {/* Kebab Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" className="h-8 w-8 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                <MoreVertical size={16} />
                <span className="sr-only">Abrir menu</span>
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="glass-panel border-border/40 w-[160px]">
            {contaTx && (
              <DropdownMenuItem onClick={() => handlePararAqui(t)} className="text-emerald-300 cursor-pointer focus:bg-emerald-500/15">
                <MapPin size={14} className="mr-2" /> Parar aqui
              </DropdownMenuItem>
            )}
            {canEdit(user) && t.status !== StatusTransacao.CANCELADO && (
              <DropdownMenuItem onClick={() => onEdit?.(t)} className="text-white cursor-pointer focus:bg-white/10">
                <Edit size={14} className="mr-2" /> Editar
              </DropdownMenuItem>
            )}
            
            {canEdit(user) && t.status !== StatusTransacao.CANCELADO && (
              <DropdownMenuItem onClick={() => handleCancelar(t.transacaoId)} className="text-yellow-400 cursor-pointer focus:bg-yellow-500/10 focus:text-yellow-400">
                <XCircle size={14} className="mr-2" /> Cancelar
              </DropdownMenuItem>
            )}
            
            {(canEdit(user) && (t.status === StatusTransacao.PENDENTE || t.status === StatusTransacao.ATRASADO)) && (
               <DropdownMenuSeparator className="bg-border/40" />
            )}

            {t.geradoAutomaticamente && (
              <DropdownMenuItem onClick={() => handleTornarManual(t.transacaoId)} className="text-primary cursor-pointer focus:bg-primary/10 focus:text-primary">
                <Hand size={14} className="mr-2" /> Tornar Manual
              </DropdownMenuItem>
            )}

            {canDelete(user) && t.origem === OrigemLancamento.TRANSACAO && (
              <DropdownMenuItem onClick={() => setDeleteConfirmId(t.transacaoId)} className="text-destructive cursor-pointer focus:bg-destructive/10 focus:text-destructive">
                <Trash2 size={14} className="mr-2" /> Excluir
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
    );
  };

  // Card Renderer for Mobile
  const MobileCard = ({ t }: { t: LancamentoResponse }) => (
    <div key={`${t.origem}-${t.id}`} className="glass-panel border-border/40 p-4 rounded-lg flex flex-col gap-3 relative">
      <div className="flex justify-between items-start">
        <div>
          <h4 className="font-bold text-white text-base flex flex-wrap items-center gap-2">
            <span className="truncate max-w-[150px]">{t.descricao}</span>
            {t.geradoAutomaticamente && <span className="text-[9px] px-1 py-0 rounded bg-primary/20 text-primary border border-primary/30 whitespace-nowrap">⚙️ Automático</span>}
            {t.tipoDespesa === 'FIXA' && <span className="text-[9px] px-1 py-0 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 whitespace-nowrap">Fixa</span>}
            {t.tipoDespesa === 'VARIAVEL' && <span className="text-[9px] px-1 py-0 rounded bg-orange-500/20 text-orange-400 border border-orange-500/30 whitespace-nowrap">Variável</span>}
            {t.origem === OrigemLancamento.PARCELA && (
              <span className="text-[9px] px-1 py-0 rounded bg-primary/20 text-primary border border-primary/30 whitespace-nowrap">
                💳 {t.numeroParcela}/{t.totalParcelas}
              </span>
            )}
          </h4>
          <span className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
             <Clock size={12} /> {t.dataReferencia.split('-').reverse().join('/')}
          </span>
        </div>
        <Badge className={`text-[10px] px-1.5 py-0 h-5 ${statusColors[t.status]}`}>
          {statusLabels[t.status]}
        </Badge>
      </div>
      
      <div className="flex justify-between items-end mt-1">
        <div className="flex flex-col gap-1">
           <span className="text-xs text-muted-foreground">
             {t.categoria || "Sem categoria"}
           </span>
           <span className="text-xs text-muted-foreground flex items-center gap-1">
             <Building size={12} className="opacity-50" /> {t.conta}
           </span>
        </div>
        <div className="flex flex-col items-end gap-2">
           <span className={`font-bold ${t.tipo === TipoTransacao.DESPESA ? 'text-red-400' : t.tipo === TipoTransacao.RECEITA ? 'text-green-400' : 'text-blue-400'}`}>
             {t.tipo === TipoTransacao.DESPESA ? "-" : t.tipo === TipoTransacao.RECEITA ? "+" : ""}
             {formatCurrency(t.valor)}
           </span>
           
           {/* Mobile Actions directly exposed or in Kebab */}
           <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-muted-foreground">
                  Opções <MoreVertical size={12} className="ml-1" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="glass-panel border-border/40">
              {resolveConta(t) && (
                <DropdownMenuItem onClick={() => handlePararAqui(t)} className="text-emerald-300 cursor-pointer">
                  <MapPin size={14} className="mr-2" /> Parar aqui
                </DropdownMenuItem>
              )}
              {canEdit(user) && t.status !== StatusTransacao.CANCELADO && (
                <DropdownMenuItem onClick={() => onEdit?.(t)} className="text-white cursor-pointer">
                  <Edit size={14} className="mr-2" /> Editar
                </DropdownMenuItem>
              )}
              {canEdit(user) && t.status !== StatusTransacao.CANCELADO && (
                <DropdownMenuItem onClick={() => handleCancelar(t.id)} className="text-yellow-400 cursor-pointer">
                  <XCircle size={14} className="mr-2" /> Cancelar
                </DropdownMenuItem>
              )}
              {canDelete(user) && (
                <>
                  <DropdownMenuSeparator className="bg-border/40" />
                  <DropdownMenuItem onClick={() => setDeleteConfirmId(t.id)} className="text-destructive cursor-pointer">
                    <Trash2 size={14} className="mr-2" /> Excluir
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );

  const totalPages = meta?.totalPages ?? 1;
  const totalElements = meta?.totalElements ?? transacoes.length;
  const currentPage = meta?.page ?? page;
  const pageSize = meta?.size ?? filters.size ?? 50;

  return (
    <>
      <div className="rounded-lg overflow-hidden">
        {isEmpty ? (
          <div className="glass-panel p-12 text-center rounded-lg border-border/40 flex flex-col items-center">
            <ArrowLeftRight size={48} className="text-muted-foreground/30 mb-4" />
            <h3 className="text-xl font-bold text-white tracking-widest uppercase mb-2">Nenhum Lançamento Encontrado</h3>
            <p className="text-muted-foreground">Tente limpar os filtros ou criar um novo lançamento.</p>
            {page > 0 && (
              <Button
                variant="outline"
                className="mt-4 border-border/50 hover:bg-white/10"
                onClick={() => onPageChange(0)}
              >
                <ChevronsLeft size={16} className="mr-2" />
                Voltar à primeira página
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop View */}
            <div className="hidden md:block glass-panel">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/40 hover:bg-transparent">
                    <TableHead className="text-muted-foreground w-[120px]">Data</TableHead>
                    <TableHead className="text-muted-foreground min-w-[200px]">Descrição/Categoria</TableHead>
                    <TableHead className="text-muted-foreground w-[130px]">Tipo</TableHead>
                    <TableHead className="text-muted-foreground w-[150px]">Conta</TableHead>
                    <TableHead className="text-muted-foreground w-[120px]">Status</TableHead>
                    <TableHead className="text-muted-foreground text-right w-[150px]">Valor</TableHead>
                    <TableHead className="text-right w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(() => {
                    const checkDate = selectedConta?.dataUltimaConciliacao;
                    const isAsc = filters?.ordem === "asc";
                    let dividerInserted = false;
                    const rows = transacoes.map((t) => {
                      const shouldInsertDivider =
                        Boolean(checkDate) &&
                        !dividerInserted &&
                        (isAsc ? t.dataReferencia > checkDate! : t.dataReferencia <= checkDate!);
                      if (shouldInsertDivider) dividerInserted = true;

                      return (
                        <Fragment key={`${t.origem}-${t.id}`}>
                          {shouldInsertDivider && (
                            <TableRow className="border-y border-dashed border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/10">
                              <TableCell
                                colSpan={7}
                                className="py-2 text-xs font-bold text-emerald-300"
                              >
                                ✓ EXTRATO CONFERIDO ATÉ{" "}
                                {checkDate!.split("-").reverse().join("/")}
                                {selectedConta?.notaUltimaConciliacao
                                  ? ` · ${selectedConta.notaUltimaConciliacao}`
                                  : ""}{" "}
                                {isAsc
                                  ? "— Lançamentos acima já foram batidos"
                                  : "— Lançamentos abaixo já foram batidos"}
                              </TableCell>
                            </TableRow>
                          )}
                          <DesktopRow t={t} />
                        </Fragment>
                      );
                    });

                    if (checkDate && !dividerInserted && transacoes.length > 0) {
                      rows.push(
                        <TableRow
                          key="conciliacao-divider-end"
                          className="border-y border-dashed border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/10"
                        >
                          <TableCell
                            colSpan={7}
                            className="py-2 text-xs font-bold text-emerald-300"
                          >
                            ✓ EXTRATO CONFERIDO ATÉ{" "}
                            {checkDate.split("-").reverse().join("/")}
                            {selectedConta?.notaUltimaConciliacao
                              ? ` · ${selectedConta.notaUltimaConciliacao}`
                              : ""}
                          </TableCell>
                        </TableRow>
                      );
                    }
                    return rows;
                  })()}
                </TableBody>
              </Table>
            </div>

            {/* Mobile View */}
            <div className="grid grid-cols-1 gap-4 md:hidden">
              {transacoes.map((t) => <MobileCard key={`${t.origem}-${t.id}`} t={t} />)}
            </div>
          </>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 glass-panel p-4 rounded-lg border-border/40">
          <span className="text-sm text-muted-foreground">
            Mostrando {currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, totalElements)} de{" "}
            <span className="font-medium text-white">{totalElements}</span> lançamentos
          </span>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 border-border/50 hover:bg-white/10"
              disabled={currentPage === 0}
              onClick={() => onPageChange(0)}
              title="Primeira página"
            >
              <ChevronsLeft size={16} />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 border-border/50 hover:bg-white/10"
              disabled={currentPage === 0}
              onClick={() => onPageChange(currentPage - 1)}
              title="Página anterior"
            >
              <ChevronLeft size={16} />
            </Button>

            <span className="px-3 text-sm text-white tabular-nums">
              {currentPage + 1} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 border-border/50 hover:bg-white/10"
              disabled={currentPage >= totalPages - 1}
              onClick={() => onPageChange(currentPage + 1)}
              title="Próxima página"
            >
              <ChevronRight size={16} />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 border-border/50 hover:bg-white/10"
              disabled={currentPage >= totalPages - 1}
              onClick={() => onPageChange(totalPages - 1)}
              title="Última página"
            >
              <ChevronsRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {/* Total summary when single page */}
      {totalPages <= 1 && transacoes.length > 0 && (
        <div className="text-center text-sm text-muted-foreground py-2">
          Total: <span className="font-medium text-white">{totalElements}</span> lançamento{totalElements !== 1 ? 's' : ''}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteConfirmId !== null} onOpenChange={() => setDeleteConfirmId(null)}>
        <DialogContent className="glass-panel border-border/40 sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-white">Excluir Transação</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja apagar permanentemente este lançamento? Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)} className="border-border/50 hover:bg-white/5 transition-colors">
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir Definitivamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
