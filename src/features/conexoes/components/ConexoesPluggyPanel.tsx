"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { api } from "@/lib/axios";
import { useAuth } from "@/hooks/use-auth";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ApiResponse, Conta, TipoConta } from "@/types";
import {
  useConexaoExecucoes,
  useConexaoVinculos,
  useConexoesList,
  useConexoesMutations,
  usePluggyStatusAmbiente,
} from "../hooks/use-conexoes";
import { ConexaoExterna, StatusConexao } from "../types";

interface CartaoSimple {
  id: number;
  nomeCartao?: string;
  bandeira?: string;
  conta?: { id: number; nome: string };
}

const STATUS_STYLE: Record<StatusConexao, string> = {
  ATIVA: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  AGUARDANDO_AUTORIZACAO: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  EXPIRADA: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  ERRO: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  REVOGADA: "bg-white/5 text-muted-foreground border-white/10",
};

export function ConexoesPluggyPanel() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";

  const { data: envStatus } = usePluggyStatusAmbiente();
  const { data: conexoes = [], isLoading } = useConexoesList();
  const { criar, revogar, sincronizar, atualizarVinculo } = useConexoesMutations();

  const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .split("T")[0];

  const [addOpen, setAddOpen] = useState(false);
  const [itemIdExterno, setItemIdExterno] = useState("");
  const [dataCorteInicial, setDataCorteInicial] = useState(firstDayOfMonth);
  const [syncAuto, setSyncAuto] = useState(true);

  const [vinculosConexao, setVinculosConexao] = useState<ConexaoExterna | null>(null);
  const [execucoesConexao, setExecucoesConexao] = useState<ConexaoExterna | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const { data: vinculos = [], isLoading: loadingVinculos } = useConexaoVinculos(
    vinculosConexao?.id ?? null
  );
  const { data: execucoes = [], isLoading: loadingExecucoes } = useConexaoExecucoes(
    execucoesConexao?.id ?? null
  );

  const { data: contas = [] } = useQuery<Conta[]>({
    queryKey: ["contas", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return (data.data ?? []).filter((c) => c.ativa && c.tipo !== TipoConta.CARTAO_CREDITO);
    },
    enabled: !!user,
  });

  const { data: cartoes = [] } = useQuery<CartaoSimple[]>({
    queryKey: ["cartoes", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<any>>("/cartoes");
      const payload = data.data;
      return Array.isArray(payload) ? payload : payload?.content ?? [];
    },
    enabled: !!user,
  });

  const fmtDateTime = (iso?: string | null) => {
    if (!iso) return "Nunca";
    try {
      return format(parseISO(iso), "dd/MM/yyyy HH:mm", { locale: ptBR });
    } catch {
      return iso;
    }
  };

  const handleCriar = async () => {
    if (!itemIdExterno.trim()) return;
    await criar.mutateAsync({
      provedor: "PLUGGY",
      itemIdExterno: itemIdExterno.trim(),
      dataCorteInicial: dataCorteInicial || undefined,
      sincronizacaoAutomatica: syncAuto,
    });
    setAddOpen(false);
    setItemIdExterno("");
  };

  const renderGuide = () => (
    <div className="glass-panel rounded-2xl p-6 border border-border/50 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Passo a passo para leigos — Conectar bancos de graça (Meu Pluggy)
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Somente leitura · Zero senha bancária no sistema · Consentimento oficial Open Finance.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 w-fit">
          <ShieldCheck className="h-3.5 w-3.5" />
          Somente Leitura
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
          <div className="font-semibold text-sm">1. Autorize seus bancos no Meu Pluggy</div>
          <p className="text-xs text-muted-foreground">
            Acesse <strong>meu.pluggy.ai</strong> (gratuito para uso pessoal) e conecte Nubank,
            Mercado Pago ou corretoras pelo fluxo oficial do banco. Copie o <code>Item ID</code> da
            conexão.
          </p>
        </div>
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
          <div className="font-semibold text-sm">2. Coloque as chaves no cofre local (.env)</div>
          <p className="text-xs text-muted-foreground">
            No arquivo <code>.env</code> do seu servidor Docker (nunca no Git e nunca na tela),
            preencha <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> e reinicie o
            backend.
          </p>
        </div>
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
          <div className="font-semibold text-sm">3. Defina a Data de Corte inicial</div>
          <p className="text-xs text-muted-foreground">
            Escolha a data a partir da qual o robô começa a importar (ex.: 1º dia do mês atual) para
            não duplicar meses que você já fechou manualmente.
          </p>
        </div>
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
          <div className="font-semibold text-sm">4. Vincule cada conta externa</div>
          <p className="text-xs text-muted-foreground">
            Clique em <strong>+ Conectar Meu Pluggy</strong>, cole o <code>Item ID</code> e mapeie
            cada conta/cartão externo para a conta correspondente no sistema. Contas sem vínculo não
            importam nada.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Status do Ambiente .env + Ações */}
      <div className="glass-panel rounded-2xl p-4 border border-border/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          {envStatus?.credenciaisConfiguradas ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-emerald-300">Credenciais Pluggy configuradas no .env</strong>{" "}
                — pronto para conectar e sincronizar (polling diário 06:00 + manual).
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>
                <strong className="text-amber-300">Aguardando chaves no .env:</strong> preencha{" "}
                <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> no arquivo{" "}
                <code>.env</code> do backend Docker.
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {conexoes.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowGuide((v) => !v)}
              className="border-white/15 bg-white/5"
            >
              {showGuide ? "Ocultar Guia" : "Ver Guia"}
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => setAddOpen(true)}
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Conectar Meu Pluggy
          </Button>
        </div>
      </div>

      {/* Guia para leigos (sempre visível no estado vazio ou quando toggled) */}
      {(conexoes.length === 0 || showGuide) && renderGuide()}

      {/* Lista de Conexões */}
      {isLoading ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-muted-foreground">
          Carregando conexões...
        </div>
      ) : conexoes.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {conexoes.map((c) => (
            <div
              key={c.id}
              className={cn(
                "glass-panel rounded-2xl p-5 border space-y-3",
                c.consentimentoExpirandoEmBreve || c.status === "EXPIRADA"
                  ? "border-amber-500/40"
                  : "border-border/50"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-base flex items-center gap-2">
                    <span>{c.instituicaoNome}</span>
                    <span
                      className={cn(
                        "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
                        STATUS_STYLE[c.status]
                      )}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Última sync: {fmtDateTime(c.ultimaSincronizacaoEm)}
                    {c.dataCorteInicial ? ` · Corte: ${c.dataCorteInicial}` : ""}
                  </div>
                </div>
                {c.vinculosPendentes > 0 && c.status !== "REVOGADA" && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    {c.vinculosPendentes} vínculo(s) pendente(s)
                  </span>
                )}
              </div>

              {c.consentimentoExpirandoEmBreve && c.status !== "REVOGADA" && (
                <div className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
                  Consentimento expira em {fmtDateTime(c.consentimentoExpiraEm)}. Renove no portal
                  Meu Pluggy para não interromper a sincronização.
                </div>
              )}

              {c.ultimoErroMensagem && c.status !== "ATIVA" && (
                <div className="text-xs px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200">
                  {c.ultimoErroCodigo ? `[${c.ultimoErroCodigo}] ` : ""}
                  {c.ultimoErroMensagem}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {c.status !== "REVOGADA" && (
                  <Button
                    size="sm"
                    disabled={sincronizar.isPending}
                    onClick={() => sincronizar.mutate({ id: c.id })}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
                  >
                    <RefreshCw
                      className={cn("h-3.5 w-3.5 mr-1.5", sincronizar.isPending && "animate-spin")}
                    />
                    Sincronizar Agora
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setVinculosConexao(c)}
                  className="border-white/15 bg-white/5"
                >
                  <Link2 className="h-3.5 w-3.5 mr-1.5" />
                  Vínculos ({c.totalVinculos})
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setExecucoesConexao(c)}
                  className="border-white/15 bg-white/5"
                >
                  <History className="h-3.5 w-3.5 mr-1.5" />
                  Histórico
                </Button>

                {c.status !== "REVOGADA" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => revogar.mutate(c.id)}
                    className="text-rose-400 hover:bg-rose-500/10 ml-auto"
                  >
                    <Unlink className="h-3.5 w-3.5 mr-1" />
                    Revogar
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Modal Adicionar Conexão Meu Pluggy */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Conectar Item do Meu Pluggy</DialogTitle>
            <DialogDescription>
              Cole o Item ID gerado após autorizar seu banco em meu.pluggy.ai. Nenhuma senha
              bancária é solicitada aqui.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Item ID (Meu Pluggy)</Label>
              <Input
                value={itemIdExterno}
                onChange={(e) => setItemIdExterno(e.target.value)}
                placeholder="Ex.: 9d8b7c6a-1234-5678-90ab-..."
                className="bg-black/40 border-white/15 font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Data de Corte Inicial</Label>
              <Input
                type="date"
                value={dataCorteInicial}
                onChange={(e) => setDataCorteInicial(e.target.value)}
                className="bg-black/40 border-white/15"
              />
              <p className="text-[11px] text-muted-foreground">
                Ignora automaticamente lançamentos anteriores a esta data para não misturar meses
                já fechados manualmente.
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={syncAuto}
                onChange={(e) => setSyncAuto(e.target.checked)}
                className="rounded border-white/20 bg-black/50"
              />
              Sincronização diária automática às 06:00
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCriar}
              disabled={!itemIdExterno.trim() || criar.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              {criar.isPending ? "Validando no Pluggy..." : "Validar e Conectar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Mapear Vínculos */}
      <Dialog
        open={!!vinculosConexao}
        onOpenChange={(open) => !open && setVinculosConexao(null)}
      >
        <DialogContent className="glass-panel border-white/15 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Mapear Vínculos — {vinculosConexao?.instituicaoNome}</DialogTitle>
            <DialogDescription>
              Contas sem vínculo interno não importam transações. Vincule cada conta externa à sua
              conta/cartão ou marque como Ignorar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 max-h-[60vh] overflow-y-auto py-2">
            {loadingVinculos ? (
              <div className="py-6 text-center text-sm text-muted-foreground">Carregando...</div>
            ) : vinculos.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma conta externa encontrada nesta conexão.
              </div>
            ) : (
              vinculos.map((v) => {
                const isCard = v.tipo === "CARTAO";
                const currentVal = v.ignorar
                  ? "IGNORAR"
                  : isCard && v.cartaoInternoId
                  ? `CARTAO:${v.cartaoInternoId}`
                  : v.contaInternaId
                  ? `CONTA:${v.contaInternaId}`
                  : null;

                return (
                  <div
                    key={v.id}
                    className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm">
                        {v.nomeExterno}{" "}
                        {v.mascaraNumero && (
                          <span className="text-xs text-muted-foreground font-mono">
                            ({v.mascaraNumero})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Tipo externo: {v.tipo} · Moeda: {v.moeda}
                      </div>
                    </div>

                    <Select
                      value={currentVal}
                      onValueChange={(val) => {
                        if (!vinculosConexao || !val) return;
                        if (val === "IGNORAR") {
                          atualizarVinculo.mutate({
                            conexaoId: vinculosConexao.id,
                            vinculoId: v.id,
                            payload: { ignorar: true },
                          });
                        } else if (val.startsWith("CARTAO:")) {
                          atualizarVinculo.mutate({
                            conexaoId: vinculosConexao.id,
                            vinculoId: v.id,
                            payload: { cartaoInternoId: Number(val.replace("CARTAO:", "")), ignorar: false },
                          });
                        } else if (val.startsWith("CONTA:")) {
                          atualizarVinculo.mutate({
                            conexaoId: vinculosConexao.id,
                            vinculoId: v.id,
                            payload: { contaInternaId: Number(val.replace("CONTA:", "")), ignorar: false },
                          });
                        }
                      }}
                    >
                      <SelectTrigger className="w-full sm:w-[240px] h-9 text-xs bg-black/40 border-white/15">
                        <SelectValue placeholder="Vincular a...">
                          {v.ignorar
                            ? "Ignorar esta conta"
                            : v.cartaoInternoNome
                            ? `Cartão: ${v.cartaoInternoNome}`
                            : v.contaInternaNome
                            ? `Conta: ${v.contaInternaNome}`
                            : "Vincular a..."}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="glass-panel border-border/50 max-h-64 z-[100]">
                        <SelectItem value="IGNORAR">Ignorar esta conta</SelectItem>
                        {isCard
                          ? cartoes.map((c) => (
                              <SelectItem key={c.id} value={`CARTAO:${c.id}`}>
                                Cartão: {c.nomeCartao || c.conta?.nome || c.bandeira || `#${c.id}`}
                              </SelectItem>
                            ))
                          : contas.map((c) => (
                              <SelectItem key={c.id} value={`CONTA:${c.id}`}>
                                Conta: {c.nome} ({c.tipo})
                              </SelectItem>
                            ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Histórico de Execuções */}
      <Dialog
        open={!!execucoesConexao}
        onOpenChange={(open) => !open && setExecucoesConexao(null)}
      >
        <DialogContent className="glass-panel border-white/15 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Histórico de Sincronizações — {execucoesConexao?.instituicaoNome}</DialogTitle>
            <DialogDescription>
              Auditoria de execuções (apenas contadores e códigos de erro — zero dado sensível).
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] overflow-auto">
            {loadingExecucoes ? (
              <div className="py-6 text-center text-sm text-muted-foreground">Carregando...</div>
            ) : execucoes.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma sincronização executada ainda.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-muted-foreground uppercase">
                    <th className="text-left py-2 px-2">Início</th>
                    <th className="text-left py-2 px-2">Origem</th>
                    <th className="text-left py-2 px-2">Status</th>
                    <th className="text-right py-2 px-2">Lidos</th>
                    <th className="text-right py-2 px-2">Novos</th>
                    <th className="text-right py-2 px-2">Dup.</th>
                  </tr>
                </thead>
                <tbody>
                  {execucoes.map((ex) => (
                    <tr key={ex.id} className="border-b border-white/5 last:border-0">
                      <td className="py-2 px-2">{fmtDateTime(ex.inicioEm)}</td>
                      <td className="py-2 px-2">{ex.origem}</td>
                      <td className="py-2 px-2 font-semibold">{ex.status}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{ex.itensLidos}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-emerald-400">
                        {ex.itensNovos}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-muted-foreground">
                        {ex.itensDuplicados}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
