"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Code2,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIaConfig, useIaHistorico, useIaMutations } from "../hooks/use-ia";
import { AnaliseIa, TipoAnaliseIa } from "../types";

const CHIPS: Record<
  "RELATORIOS" | "INVESTIMENTOS",
  Array<{ label: string; tipo: TipoAnaliseIa; pergunta: string }>
> = {
  RELATORIOS: [
    {
      label: "Raio-X dos gastos e orçamento 2 camadas",
      tipo: "GASTOS",
      pergunta: "Faça um diagnóstico dos meus gastos do mês separando piso fixo e variáveis.",
    },
    {
      label: "Quais categorias estão estourando o teto?",
      tipo: "ORCAMENTO_FIXOS",
      pergunta: "Quais categorias estão mais pressionadas no meu orçamento atual e onde agir primeiro?",
    },
  ],
  INVESTIMENTOS: [
    {
      label: "Alocação da carteira e ritmo até R$ 74k / R$ 600k",
      tipo: "PATRIMONIO",
      pergunta: "Analise minha alocação por classe de ativo, proventos 12m e distância para as metas de R$ 74 mil e R$ 600 mil.",
    },
    {
      label: "Equilíbrio entre Reserva e Longo Prazo",
      tipo: "METAS",
      pergunta: "Como está meu progresso rumo à Reserva de Emergência e ao Patrimônio Alvo?",
    },
  ],
};

export function ConsultorIaPanel({
  contexto,
}: {
  contexto: "RELATORIOS" | "INVESTIMENTOS";
}) {
  const { data: config } = useIaConfig();
  const { data: historico = [] } = useIaHistorico();
  const { gerarAnalise, deletarAnalise } = useIaMutations();

  const [pergunta, setPergunta] = useState("");
  const [analiseAtual, setAnaliseAtual] = useState<AnaliseIa | null>(null);
  const [showJson, setShowJson] = useState(false);

  const exibida = analiseAtual ?? historico[0] ?? null;

  const handleEnviar = async (tipo: TipoAnaliseIa, texto: string) => {
    if (!texto.trim()) return;
    const res = await gerarAnalise.mutateAsync({
      tipo,
      pergunta: texto.trim(),
    });
    setAnaliseAtual(res);
    setPergunta("");
    setShowJson(false);
  };

  const fmtDate = (iso: string) => {
    try {
      return format(parseISO(iso), "dd/MM HH:mm", { locale: ptBR });
    } catch {
      return iso;
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-5 border border-violet-500/25 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-400" />
            Consultor IA ({config?.provedor ?? "MUSE"} · {config?.modelo ?? "muse-default"})
          </h3>
          <p className="text-xs text-muted-foreground">
            Envia apenas agregados matemáticos sanitizados — nunca extrato cru nem dados pessoais.
          </p>
        </div>
        <span className="text-[11px] px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 w-fit">
          {config?.chaveConfiguradaNoAmbiente
            ? "Provedor pronto ✓"
            : `Configure ${config?.chaveEnvRef ?? "IA_MUSE_API_KEY"} no .env`}
        </span>
      </div>

      {/* Chips rápidos */}
      <div className="flex flex-wrap gap-2">
        {CHIPS[contexto].map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={gerarAnalise.isPending}
            onClick={() => handleEnviar(chip.tipo, chip.pergunta)}
            className="text-xs px-3 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/30 text-violet-200 hover:bg-violet-500/20 transition-colors"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Pergunta livre */}
      <div className="flex gap-2">
        <Input
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && pergunta.trim()) {
              handleEnviar(contexto === "INVESTIMENTOS" ? "PATRIMONIO" : "GASTOS", pergunta);
            }
          }}
          placeholder="Faça uma pergunta sobre seus agregados financeiros..."
          className="bg-black/40 border-white/15 text-sm"
        />
        <Button
          disabled={!pergunta.trim() || gerarAnalise.isPending}
          onClick={() =>
            handleEnviar(contexto === "INVESTIMENTOS" ? "PATRIMONIO" : "GASTOS", pergunta)
          }
          className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shrink-0"
        >
          <Send className="h-4 w-4 mr-1.5" />
          {gerarAnalise.isPending ? "Analisando..." : "Analisar"}
        </Button>
      </div>

      {/* Resposta + Inspetor de JSON + Histórico */}
      {exibida && (
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs text-muted-foreground">
              <strong className="text-foreground">{exibida.pergunta}</strong> · {exibida.provedor} (
              {exibida.modelo}) · {fmtDate(exibida.criadoEm)}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px] border-white/15 bg-white/5"
                onClick={() => setShowJson((v) => !v)}
              >
                <Code2 className="h-3.5 w-3.5 mr-1" />
                {showJson ? "Ocultar JSON" : "Inspecionar JSON enviado"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-400"
                onClick={() => {
                  deletarAnalise.mutate(exibida.id);
                  if (analiseAtual?.id === exibida.id) setAnaliseAtual(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
            {exibida.resposta}
          </div>

          {showJson && (
            <div className="space-y-1">
              <div className="text-[11px] text-emerald-400 font-semibold">
                Payload agregado exato enviado ao provedor (zero extrato cru / zero dado pessoal):
              </div>
              <pre className="text-[11px] bg-black/70 border border-white/10 rounded-lg p-3 overflow-x-auto text-slate-300 max-h-64">
                {exibida.contextoResumoJson}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Aviso Fixo Obrigatório */}
      <div className="flex items-center gap-2 text-[11px] px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>
          Análise estritamente informativa baseada em agregados — não é recomendação de investimento
          e a IA nunca executa ações financeiras.
        </span>
      </div>
    </div>
  );
}
