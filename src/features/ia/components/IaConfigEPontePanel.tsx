"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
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
import {
  useIaConfig,
  useIaMutations,
  useTokensAssistente,
} from "../hooks/use-ia";
import { ProvedorIa, TokenAssistenteCriado } from "../types";

const PROVIDER_DEFAULTS: Record<
  ProvedorIa,
  { label: string; modelo: string; envRef: string; needsBaseUrl: boolean }
> = {
  MUSE: {
    label: "Muse (Padrão · OpenAI-Compatible)",
    modelo: "muse-default",
    envRef: "IA_MUSE_API_KEY",
    needsBaseUrl: true,
  },
  CLAUDE: {
    label: "Anthropic Claude",
    modelo: "claude-sonnet-4-5",
    envRef: "IA_ANTHROPIC_API_KEY",
    needsBaseUrl: false,
  },
  GEMINI: {
    label: "Google Gemini",
    modelo: "gemini-2.5-pro",
    envRef: "IA_GEMINI_API_KEY",
    needsBaseUrl: false,
  },
  OPENAI: {
    label: "OpenAI (GPT)",
    modelo: "gpt-4o",
    envRef: "IA_OPENAI_API_KEY",
    needsBaseUrl: false,
  },
  OPENAI_COMPATIBLE: {
    label: "Outro OpenAI-Compatible / Local (Ollama)",
    modelo: "llama3.3:70b",
    envRef: "IA_CUSTOM_API_KEY",
    needsBaseUrl: true,
  },
};

export function IaConfigEPontePanel() {
  const { data: config } = useIaConfig();
  const { data: tokens = [] } = useTokensAssistente();
  const { salvarConfig, criarToken, revogarToken } = useIaMutations();

  const [provedor, setProvedor] = useState<ProvedorIa>("MUSE");
  const [modelo, setModelo] = useState("muse-default");
  const [baseUrl, setBaseUrl] = useState("");
  const [limiteMensal, setLimiteMensal] = useState("100");
  const [ativo, setAtivo] = useState(true);

  // Modal Novo Token do Sete
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenNome, setTokenNome] = useState("Sete - Chat Principal");
  const [diasValidade, setDiasValidade] = useState("90");
  const [tokenRecemCriado, setTokenRecemCriado] = useState<TokenAssistenteCriado | null>(null);

  useEffect(() => {
    if (config) {
      setProvedor(config.provedor);
      setModelo(config.modelo);
      setBaseUrl(config.baseUrl ?? "");
      setLimiteMensal(String(config.limiteMensalChamadas ?? 100));
      setAtivo(config.ativo);
    }
  }, [config]);

  const handleChangeProvedor = (next: ProvedorIa) => {
    setProvedor(next);
    setModelo(PROVIDER_DEFAULTS[next].modelo);
  };

  const handleSalvarConfig = () => {
    salvarConfig.mutate({
      provedor,
      modelo: modelo.trim() || PROVIDER_DEFAULTS[provedor].modelo,
      baseUrl: baseUrl.trim() || undefined,
      chaveEnvRef: PROVIDER_DEFAULTS[provedor].envRef,
      ativo,
      limiteMensalChamadas: Number(limiteMensal) || 100,
    });
  };

  const handleGerarToken = async () => {
    const created = await criarToken.mutateAsync({
      nome: tokenNome.trim() || "Assistente Sete",
      diasValidade: Number(diasValidade) || 90,
    });
    setTokenRecemCriado(created);
    setTokenModalOpen(false);
  };

  const copyText = (val: string) => {
    navigator.clipboard.writeText(val);
    toast.success("Copiado para a área de transferência!");
  };

  const fmtDate = (iso?: string | null) => {
    if (!iso) return "—";
    try {
      return format(parseISO(iso), "dd/MM/yyyy HH:mm", { locale: ptBR });
    } catch {
      return iso;
    }
  };

  const envRefAtual = PROVIDER_DEFAULTS[provedor].envRef;

  return (
    <div className="space-y-6">
      {/* BLOCO 1: IA PLUGÁVEL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 border border-border/50 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-violet-400" />
                IA Plugável (Painel Interno)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Padrão definido como <strong>Muse</strong>, mas você pode alternar para Claude,
                Gemini, OpenAI ou Ollama.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Provedor Padrão</Label>
              <Select
                value={provedor}
                onValueChange={(v) => v && handleChangeProvedor(v as ProvedorIa)}
              >
                <SelectTrigger className="w-full bg-black/40 border-white/15">
                  <SelectValue>{PROVIDER_DEFAULTS[provedor].label}</SelectValue>
                </SelectTrigger>
                <SelectContent className="glass-panel border-border/50 z-[100]">
                  {(Object.keys(PROVIDER_DEFAULTS) as ProvedorIa[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {PROVIDER_DEFAULTS[k].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Modelo</Label>
                <Input
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  className="bg-black/40 border-white/15"
                />
              </div>
              <div className="space-y-1">
                <Label>Limite Mensal de Chamadas</Label>
                <Input
                  type="number"
                  value={limiteMensal}
                  onChange={(e) => setLimiteMensal(e.target.value)}
                  className="bg-black/40 border-white/15"
                />
              </div>
            </div>

            {PROVIDER_DEFAULTS[provedor].needsBaseUrl && (
              <div className="space-y-1">
                <Label>Base URL (Muse / OpenAI-Compatible)</Label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.muse.../v1"
                  className="bg-black/40 border-white/15 font-mono text-xs"
                />
              </div>
            )}

            <div className="rounded-xl p-3 border border-white/10 bg-white/[0.03] text-xs space-y-1">
              {config?.chaveConfiguradaNoAmbiente && config.chaveEnvRef === envRefAtual ? (
                <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Variável {envRefAtual} configurada no .env do servidor
                </div>
              ) : (
                <div className="flex items-center gap-2 text-amber-300 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Defina {envRefAtual} no .env do backend Docker
                </div>
              )}
              <p className="text-muted-foreground">
                Chaves nunca são gravadas no banco nem expostas no navegador. Uso no mês:{" "}
                <strong>
                  {config?.chamadasNoMes ?? 0} / {config?.limiteMensalChamadas ?? 100}
                </strong>
                .
              </p>
            </div>

            <Button
              onClick={handleSalvarConfig}
              disabled={salvarConfig.isPending}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              Salvar Configuração de IA
            </Button>
          </div>
        </div>

        {/* BLOCO 2: PONTE SEGURA DO SETE (API / MCP + TAILSCALE) */}
        <div className="glass-panel rounded-2xl p-5 border border-border/50 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Bot className="h-5 w-5 text-sky-400" />
                Ponte Segura do Assistente (Sete)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Acesso via API/MCP local em rede privada <strong>Tailscale</strong> — zero acesso ao
                banco e trava <code>403</code> contra qualquer escrita financeira.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setTokenModalOpen(true)}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shrink-0"
            >
              <Plus className="h-4 w-4 mr-1" />
              Gerar Token
            </Button>
          </div>

          <div className="rounded-xl p-3 bg-sky-500/10 border border-sky-500/25 text-xs text-sky-200 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-sky-300" />
              Permissões Estritas (ROLE_ASSISTANT_LIMITED)
            </div>
            <div>
              <strong>Permitido:</strong> disparar sync, listar Caixa de Entrada, gravar sugestões
              marcadas como Sete, preparar lote e ler resumos agregados.
            </div>
            <div>
              <strong>Bloqueado (403):</strong> aprovar lançamentos, criar/editar transações,
              pagamentos, ordens de ativos e leitura de chaves/segredos.
            </div>
          </div>

          {/* Token recém-criado (exibido 1 única vez) */}
          {tokenRecemCriado && (
            <div className="rounded-xl p-3.5 bg-emerald-500/10 border border-emerald-500/35 space-y-2">
              <div className="text-xs font-bold text-emerald-300">
                Token gerado! Copie agora — ele não será exibido novamente:
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[11px] bg-black/60 border border-white/10 rounded-lg px-2.5 py-2 overflow-x-auto text-emerald-200">
                  {tokenRecemCriado.tokenPuroExibirUmaVez}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(tokenRecemCriado.tokenPuroExibirUmaVez)}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Use como <code>GF_AGENT_TOKEN</code> no adaptador{" "}
                <code>mcp-agente-sete/server.mjs</code> apontando para seu IP privado Tailscale (
                <code>http://100.x.y.z:8087/api/agente</code>).
              </div>
            </div>
          )}

          {/* Lista de Tokens */}
          <div className="space-y-2">
            {tokens.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground border border-dashed border-white/10 rounded-xl">
                Nenhum token gerado para o Sete ainda.
              </div>
            ) : (
              tokens.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">{t.nome}</span>
                      <code className="text-[10px] text-muted-foreground">{t.prefixoToken}•••</code>
                      <span
                        className={
                          t.ativo && !t.revogadoEm
                            ? "text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300"
                            : "text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300"
                        }
                      >
                        {t.ativo && !t.revogadoEm ? "Ativo" : "Revogado"}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Último uso: {fmtDate(t.ultimoUsoEm)} {t.ultimoIp ? `(${t.ultimoIp})` : ""}
                    </div>
                  </div>

                  {t.ativo && !t.revogadoEm && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-400 hover:bg-rose-500/10 h-8"
                      onClick={() => revogarToken.mutate(t.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Revogar
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal Gerar Token */}
      <Dialog open={tokenModalOpen} onOpenChange={setTokenModalOpen}>
        <DialogContent className="glass-panel border-white/15 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gerar Token Revogável para o Sete</DialogTitle>
            <DialogDescription>
              O token será restrito exclusivamente a /api/agente/** com auditoria de cada chamada.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Identificação do Token</Label>
              <Input
                value={tokenNome}
                onChange={(e) => setTokenNome(e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>
            <div className="space-y-1">
              <Label>Validade (dias)</Label>
              <Input
                type="number"
                value={diasValidade}
                onChange={(e) => setDiasValidade(e.target.value)}
                className="bg-black/40 border-white/15"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTokenModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleGerarToken}
              disabled={criarToken.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
            >
              Gerar Token Seguro
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
