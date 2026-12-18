"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Brain,
  Link2,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/axios";
import { AppLayout } from "@/components/layout/AppLayout";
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
import { ApiResponse, Categoria, Conta, TipoConta } from "@/types";
import {
  useCaixaEntradaMutations,
  useRegrasCategorizacao,
} from "@/features/caixa-entrada/hooks/use-caixa-entrada";
import {
  AcaoStaging,
  DirecaoMovimento,
  TipoCorrespondenciaRegra,
} from "@/features/caixa-entrada/types";

type ConfigTab = "regras" | "conexoes" | "ia";

export default function ConfiguracoesPage() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || "unknown_tenant";
  const [activeTab, setActiveTab] = useState<ConfigTab>("regras");

  const { data: regras = [], isLoading: loadingRegras } = useRegrasCategorizacao();
  const { criarRegra, atualizarRegra, deletarRegra } = useCaixaEntradaMutations();

  const [modalOpen, setModalOpen] = useState(false);
  const [padrao, setPadrao] = useState("");
  const [tipoMatch, setTipoMatch] = useState<TipoCorrespondenciaRegra>("CONTEM");
  const [direcao, setDirecao] = useState<string>("SAIDA");
  const [acaoSugerida, setAcaoSugerida] = useState<AcaoStaging>("CATEGORIZAR");
  const [categoriaId, setCategoriaId] = useState<string>("");
  const [contaDestinoId, setContaDestinoId] = useState<string>("");

  const { data: categorias = [] } = useQuery<Categoria[]>({
    queryKey: ["categorias", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Categoria[]>>("/categorias");
      return data.data ?? [];
    },
    enabled: !!user,
  });

  const { data: contas = [] } = useQuery<Conta[]>({
    queryKey: ["contas", tenantId],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Conta[]>>("/contas");
      return (data.data ?? []).filter((c) => c.ativa && c.tipo !== TipoConta.CARTAO_CREDITO);
    },
    enabled: !!user,
  });

  const handleCriarRegra = async () => {
    if (!padrao.trim()) return;
    await criarRegra.mutateAsync({
      padraoDescricao: padrao.trim(),
      tipoCorrespondencia: tipoMatch,
      direcao: direcao === "AMBAS" ? null : (direcao as DirecaoMovimento),
      acaoSugerida,
      categoriaId: acaoSugerida === "CATEGORIZAR" && categoriaId ? Number(categoriaId) : null,
      contaDestinoPadraoId:
        acaoSugerida === "TRANSFERENCIA" && contaDestinoId ? Number(contaDestinoId) : null,
      prioridade: 10,
      ativa: true,
    });
    setModalOpen(false);
    setPadrao("");
    setCategoriaId("");
    setContaDestinoId("");
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Settings className="h-7 w-7 text-primary shrink-0" />
            Configurações & Integrações
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Regras aprendidas da Caixa de Entrada, conexões bancárias (Meu Pluggy) e IA plugável.
          </p>
        </div>

        {/* Abas */}
        <div className="flex flex-wrap gap-2 border-b border-border/50 pb-3">
          <Button
            variant={activeTab === "regras" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("regras")}
            className={
              activeTab === "regras"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }
          >
            <Brain className="h-4 w-4 mr-2" />
            Regras de Categorização ({regras.length})
          </Button>
          <Button
            variant={activeTab === "conexoes" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("conexoes")}
            className={
              activeTab === "conexoes"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }
          >
            <Link2 className="h-4 w-4 mr-2" />
            Conexões (Meu Pluggy)
          </Button>
          <Button
            variant={activeTab === "ia" ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab("ia")}
            className={
              activeTab === "ia"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }
          >
            <Sparkles className="h-4 w-4 mr-2" />
            IA Plugável & Ponte Sete
          </Button>
        </div>

        {/* ABA 1: REGRAS DE CATEGORIZAÇÃO (ATIVA NA FASE 1) */}
        {activeTab === "regras" && (
          <div className="glass-panel rounded-2xl p-5 border border-border/50 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Regras Aprendidas & Manuais</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Regras apenas <strong>sugerem</strong> categoria ou transferência na Caixa de Entrada — nunca aprovam sozinhas.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setModalOpen(true)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Nova Regra
              </Button>
            </div>

            {loadingRegras ? (
              <div className="py-8 text-center text-sm text-muted-foreground">Carregando regras...</div>
            ) : regras.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground border border-dashed border-white/10 rounded-xl">
                Nenhuma regra cadastrada ainda. Aprove um item na Caixa de Entrada marcando{" "}
                <strong>&ldquo;Lembrar regra&rdquo;</strong> ou clique em <strong>Nova Regra</strong>.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="text-left py-2.5 px-3">Padrão Normalizado</th>
                      <th className="text-left py-2.5 px-3">Match</th>
                      <th className="text-left py-2.5 px-3">Ação</th>
                      <th className="text-left py-2.5 px-3">Destino / Categoria</th>
                      <th className="text-right py-2.5 px-3">Usos</th>
                      <th className="text-right py-2.5 px-3">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regras.map((r) => (
                      <tr key={r.id} className="border-b border-white/5 last:border-0">
                        <td className="py-3 px-3 font-mono text-xs">{r.padraoDescricao}</td>
                        <td className="py-3 px-3 text-xs text-muted-foreground">
                          {r.tipoCorrespondencia}
                        </td>
                        <td className="py-3 px-3 text-xs">
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
                            {r.acaoSugerida}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {r.categoriaNome || r.contaDestinoPadraoNome || "—"}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-xs">
                          {r.vezesAplicada}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] border-white/10 bg-white/5"
                              onClick={() =>
                                atualizarRegra.mutate({
                                  id: r.id,
                                  payload: {
                                    padraoDescricao: r.padraoDescricao,
                                    tipoCorrespondencia: r.tipoCorrespondencia,
                                    direcao: r.direcao,
                                    acaoSugerida: r.acaoSugerida,
                                    categoriaId: r.categoriaId,
                                    contaDestinoPadraoId: r.contaDestinoPadraoId,
                                    prioridade: r.prioridade,
                                    ativa: !r.ativa,
                                  },
                                })
                              }
                            >
                              {r.ativa ? "Ativa" : "Pausada"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-400"
                              onClick={() => deletarRegra.mutate(r.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ABA 2: CONEXÕES MEU PLUGGY (GUIA PARA LEIGOS — FASE 2) */}
        {activeTab === "conexoes" && (
          <div className="glass-panel rounded-2xl p-6 border border-border/50 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">
                  Guia para Leigos — Como conectar seus bancos via Meu Pluggy
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Somente leitura · Gratuito para uso pessoal · Sua senha bancária nunca passa por este sistema.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/25 w-fit">
                <ShieldCheck className="h-3.5 w-3.5" />
                Conector automático chega na Fase 2
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
                <div className="font-semibold text-sm">1. Crie sua conta gratuita no Meu Pluggy</div>
                <p className="text-xs text-muted-foreground">
                  Acesse <strong>meu.pluggy.ai</strong> e autorize Nubank, Mercado Pago e corretoras direto no
                  fluxo oficial do Open Finance do seu banco.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
                <div className="font-semibold text-sm">2. Coloque as chaves no cofre local (.env)</div>
                <p className="text-xs text-muted-foreground">
                  Copie <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> no arquivo{" "}
                  <code>.env</code> do backend Docker — nunca na tela e nunca no Git.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
                <div className="font-semibold text-sm">3. Defina a Data de Corte inicial</div>
                <p className="text-xs text-muted-foreground">
                  Escolha a partir de qual dia o robô deve importar (ex.: início do mês atual) para não
                  misturar meses que você já fechou manualmente.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
                <div className="font-semibold text-sm">4. Vincule cada conta externa à sua conta</div>
                <p className="text-xs text-muted-foreground">
                  Enquanto isso, você já pode importar extratos <strong>OFX/CSV</strong> direto na{" "}
                  <strong>Caixa de Entrada</strong> usando exatamente o mesmo motor anti-duplicidade!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ABA 3: IA PLUGÁVEL & PONTE SETE (FASE 4) */}
        {activeTab === "ia" && (
          <div className="glass-panel rounded-2xl p-6 border border-border/50 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">IA Plugável (Muse Padrão) & Ponte Segura do Sete</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Arquitetura preparada para Fase 4: Muse como padrão, plugável para Claude/Gemini/OpenAI e
                  Ponte MCP/Tailscale revogável para o Sete sem acesso ao banco.
                </p>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 w-fit">
                Planejado na Fase 4
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-muted-foreground">
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
                <div className="text-sm font-semibold text-foreground">Painel Consultor IA</div>
                <p>
                  Envia somente agregados matemáticos (Termômetro 50/30/20, Orçamento 2 Camadas e Carteira),
                  com botão para inspecionar o JSON exato enviado.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
                <div className="text-sm font-semibold text-foreground">Ponte Segura do Sete (MCP + Tailscale)</div>
                <p>
                  Token revogável com <code>ROLE_ASSISTANT_LIMITED</code>: permite disparar sync, sugerir categorias
                  e montar lotes para sua aprovação — bloqueando 403 qualquer escrita financeira.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Nova Regra */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nova Regra de Categorização</DialogTitle>
            <DialogDescription>
              Quando um lançamento importado combinar com este padrão, a sugestão já virá preenchida.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Padrão na Descrição</Label>
              <Input
                value={padrao}
                onChange={(e) => setPadrao(e.target.value)}
                placeholder="Ex.: ASSAI, IFOOD, XP INVESTIMENTOS"
                className="bg-black/40 border-white/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Correspondência</Label>
                <Select
                  value={tipoMatch}
                  onValueChange={(v) => v && setTipoMatch(v as TipoCorrespondenciaRegra)}
                >
                  <SelectTrigger className="bg-black/40 border-white/10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CONTEM">Contém</SelectItem>
                    <SelectItem value="COMECA_COM">Começa com</SelectItem>
                    <SelectItem value="EXATO">Exato</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Direção</Label>
                <Select value={direcao} onValueChange={(v) => setDirecao(v ?? "SAIDA")}>
                  <SelectTrigger className="bg-black/40 border-white/10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SAIDA">Saída</SelectItem>
                    <SelectItem value="ENTRADA">Entrada</SelectItem>
                    <SelectItem value="AMBAS">Ambas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Ação Sugerida</Label>
              <Select
                value={acaoSugerida}
                onValueChange={(v) => v && setAcaoSugerida(v as AcaoStaging)}
              >
                <SelectTrigger className="bg-black/40 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CATEGORIZAR">Categorizar</SelectItem>
                  <SelectItem value="TRANSFERENCIA">Transferência / Aporte</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {acaoSugerida === "CATEGORIZAR" ? (
              <div className="space-y-1">
                <Label>Categoria Sugerida</Label>
                <Select value={categoriaId || null} onValueChange={(v) => setCategoriaId(v ?? "")}>
                  <SelectTrigger className="w-full bg-black/40 border-white/15">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/50 max-h-72 z-[100]">
                    {categorias.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nome} ({c.tipo})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label>Conta Destino Sugerida</Label>
                <Select value={contaDestinoId || null} onValueChange={(v) => setContaDestinoId(v ?? "")}>
                  <SelectTrigger className="w-full bg-black/40 border-white/15">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent className="glass-panel border-border/50 max-h-72 z-[100]">
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nome} ({c.tipo})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCriarRegra}
              disabled={!padrao.trim() || criarRegra.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              Salvar Regra
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
