"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowUpRight,
  FolderTree,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { AppLayout } from "@/components/layout/AppLayout";
import { CategoriaFormDialog } from "./components/categoria-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ApiResponse, Categoria, CategoriaRequest } from "@/types";
import { TipoCategoria, TIPO_CATEGORIA_LABELS } from "@/types";

type TabMode = "DESPESA" | "RECEITA" | "TODAS";
type ViewMode = "hierarquia" | "lista";

export default function CategoriasPage() {
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<TabMode>("DESPESA");
  const [viewMode, setViewMode] = useState<ViewMode>("hierarquia");
  const [searchTerm, setSearchTerm] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [initialFormData, setInitialFormData] = useState<
    Partial<CategoriaRequest> | undefined
  >(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Categoria | null>(null);

  const { data: categorias = [], isLoading } = useQuery<Categoria[]>({
    queryKey: ["categorias", "ALL"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Categoria[]>>("/categorias");
      return data.data ?? [];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/categorias/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categorias"] });
      toast.success("Categoria excluída com sucesso!");
      setDeleteTarget(null);
    },
    onError: () => toast.error("Erro ao excluir categoria (verifique se possui lançamentos vinculados)."),
  });

  // KPIs do plano de contas
  const stats = useMemo(() => {
    const despesas = categorias.filter((c) => c.tipo === TipoCategoria.DESPESA);
    const receitas = categorias.filter((c) => c.tipo === TipoCategoria.RECEITA);
    const principais = categorias.filter((c) => !c.categoriaPaiId);
    const subcategorias = categorias.filter((c) => Boolean(c.categoriaPaiId));

    return {
      total: categorias.length,
      despesasCount: despesas.length,
      receitasCount: receitas.length,
      principaisCount: principais.length,
      subcategoriasCount: subcategorias.length,
    };
  }, [categorias]);

  // Base filtrada por aba
  const byTab = useMemo(() => {
    if (tab === "TODAS") return categorias;
    return categorias.filter((c) => c.tipo === tab);
  }, [categorias, tab]);

  // Lista plana filtrada por busca
  const filteredFlat = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return byTab;
    return byTab.filter(
      (c) =>
        c.nome.toLowerCase().includes(q) ||
        (c.categoriaPaiNome || "").toLowerCase().includes(q)
    );
  }, [byTab, searchTerm]);

  // Grupos hierárquicos (Categoria Pai -> Subcategorias)
  const hierarchyGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const roots = byTab.filter((c) => !c.categoriaPaiId);
    const subMap = new Map<number, Categoria[]>();

    byTab
      .filter((c) => Boolean(c.categoriaPaiId))
      .forEach((sub) => {
        const pid = sub.categoriaPaiId as number;
        const arr = subMap.get(pid) || [];
        arr.push(sub);
        subMap.set(pid, arr);
      });

    // Também captura eventuais subcategorias órfãs (caso o pai seja de outro tipo)
    const rootIds = new Set(roots.map((r) => r.id));
    const orphans = byTab.filter(
      (c) => Boolean(c.categoriaPaiId) && !rootIds.has(c.categoriaPaiId as number)
    );

    const groups = roots
      .map((root) => {
        const allSubs = (subMap.get(root.id) || []).sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR")
        );
        if (!q) {
          return { root, subs: allSubs };
        }
        const rootMatches = root.nome.toLowerCase().includes(q);
        const matchingSubs = allSubs.filter((s) => s.nome.toLowerCase().includes(q));
        if (!rootMatches && matchingSubs.length === 0) return null;
        return { root, subs: rootMatches ? allSubs : matchingSubs };
      })
      .filter(Boolean) as { root: Categoria; subs: Categoria[] }[];

    groups.sort((a, b) => a.root.nome.localeCompare(b.root.nome, "pt-BR"));

    return { groups, orphans };
  }, [byTab, searchTerm]);

  // Handlers
  const openCreateRoot = () => {
    setEditingId(null);
    setInitialFormData({
      nome: "",
      tipo: tab === "RECEITA" ? TipoCategoria.RECEITA : TipoCategoria.DESPESA,
      cor: tab === "RECEITA" ? "#10b981" : "#3b82f6",
      categoriaPaiId: null,
    });
    setDialogOpen(true);
  };

  const openCreateSub = (parent: Categoria) => {
    setEditingId(null);
    setInitialFormData({
      nome: "",
      tipo: parent.tipo,
      cor: parent.cor || "#3b82f6",
      categoriaPaiId: parent.id,
    });
    setDialogOpen(true);
  };

  const openEdit = (cat: Categoria) => {
    setEditingId(cat.id);
    setInitialFormData({
      nome: cat.nome,
      tipo: cat.tipo,
      cor: cat.cor || "#3b82f6",
      icone: cat.icone || "",
      categoriaPaiId: cat.categoriaPaiId ?? null,
    });
    setDialogOpen(true);
  };

  const getDefaultColor = (cat: Categoria) =>
    cat.cor || (cat.tipo === TipoCategoria.RECEITA ? "#10b981" : "#3b82f6");

  return (
    <AppLayout>
      <div className="space-y-6 pb-8 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
              <Tags className="h-7 w-7 text-foreground/85" />
              Categorias
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Estruture seu plano de contas em categorias principais e subcategorias para relatórios precisos.
            </p>
          </div>

          <Button
            size="sm"
            onClick={openCreateRoot}
            className="h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-1.5 px-3.5"
          >
            <Plus className="h-4 w-4" />
            Nova Categoria
          </Button>
        </div>

        {/* 4 KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="glass-panel rounded-xl border border-border/50 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total de Categorias
            </span>
            <p className="text-2xl font-extrabold tabular-nums text-foreground mt-1.5">
              {stats.total}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.principaisCount} principais · {stats.subcategoriasCount} subcategorias
            </p>
          </div>

          <div className="glass-panel rounded-xl border border-red-500/20 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <ArrowDownRight className="h-3.5 w-3.5 text-red-400" />
              Despesas
            </span>
            <p className="text-2xl font-extrabold tabular-nums text-red-400 mt-1.5">
              {stats.despesasCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Grupos de saída e custos</p>
          </div>

          <div className="glass-panel rounded-xl border border-emerald-500/20 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" />
              Receitas
            </span>
            <p className="text-2xl font-extrabold tabular-nums text-emerald-400 mt-1.5">
              {stats.receitasCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Fontes de entrada</p>
          </div>

          <div className="glass-panel rounded-xl border border-border/50 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <FolderTree className="h-3.5 w-3.5 text-foreground/75" />
              Subcategorias
            </span>
            <p className="text-2xl font-extrabold tabular-nums text-foreground mt-1.5">
              {stats.subcategoriasCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Detalhamento por grupo pai</p>
          </div>
        </div>

        {/* Toolbar: Abas + Busca + Toggle de Visualização */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border/50 bg-black/40 p-1 w-fit flex-wrap">
            <button
              type="button"
              onClick={() => setTab("DESPESA")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-all",
                tab === "DESPESA"
                  ? "bg-white/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowDownRight className="h-4 w-4 text-red-400" />
              Despesas
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
                {stats.despesasCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab("RECEITA")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-all",
                tab === "RECEITA"
                  ? "bg-white/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowUpRight className="h-4 w-4 text-emerald-400" />
              Receitas
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
                {stats.receitasCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab("TODAS")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-all",
                tab === "TODAS"
                  ? "bg-white/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Todas
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
                {stats.total}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar categoria ou sub..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 pl-9 pr-8 bg-black/40 border-border/50 text-sm"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center rounded-lg border border-border/50 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setViewMode("hierarquia")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "hierarquia"
                    ? "bg-white/10 text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Hierarquia
              </button>
              <button
                type="button"
                onClick={() => setViewMode("lista")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "lista"
                    ? "bg-white/10 text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <List className="h-3.5 w-3.5" />
                Lista
              </button>
            </div>
          </div>
        </div>

        {/* Conteúdo */}
        {isLoading ? (
          <div className="glass-panel rounded-2xl border border-border/40 py-20 text-center text-sm text-muted-foreground">
            Carregando categorias...
          </div>
        ) : filteredFlat.length === 0 ? (
          <div className="glass-panel rounded-2xl border border-border/40 py-16 px-4 text-center">
            <Tags className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm font-semibold text-foreground">
              {searchTerm
                ? "Nenhuma categoria encontrada com essa busca."
                : "Nenhuma categoria cadastrada nesta aba."}
            </p>
            {searchTerm ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchTerm("")}
                className="mt-3 border-border/60 text-xs"
              >
                Limpar busca
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={openCreateRoot}
                className="mt-4 bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Criar primeira categoria
              </Button>
            )}
          </div>
        ) : viewMode === "lista" ? (
          <div className="glass-panel rounded-2xl border border-border/50 overflow-hidden">
            <div className="hidden sm:grid grid-cols-[1fr_110px_180px_110px] items-center gap-3 px-4 py-2.5 bg-white/[0.03] border-b border-border/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <span>Categoria</span>
              <span>Tipo</span>
              <span>Categoria Pai</span>
              <span className="text-right">Ações</span>
            </div>
            <div className="divide-y divide-border/35">
              {filteredFlat.map((cat) => (
                <div
                  key={cat.id}
                  className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_110px_180px_110px] items-center gap-3 px-4 py-3 hover:bg-white/[0.025] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0 border border-white/20"
                      style={{ backgroundColor: getDefaultColor(cat) }}
                    />
                    <span className="text-sm font-bold text-foreground truncate">
                      {cat.nome}
                    </span>
                  </div>

                  <div className="hidden sm:block">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                        cat.tipo === TipoCategoria.RECEITA
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-red-500/30 bg-red-500/10 text-red-400"
                      )}
                    >
                      {TIPO_CATEGORIA_LABELS[cat.tipo]}
                    </span>
                  </div>

                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                    {cat.categoriaPaiNome ? (
                      <>
                        <FolderTree className="h-3.5 w-3.5 opacity-60 shrink-0" />
                        <span className="truncate">{cat.categoriaPaiNome}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground/50">Principal</span>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(cat)}
                      className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-white/10"
                      title="Editar"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(cat)}
                      className="h-8 w-8 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                      title="Excluir"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {hierarchyGroups.groups.map(({ root, subs }) => (
              <div
                key={root.id}
                className="glass-panel rounded-2xl border border-border/55 overflow-hidden hover:border-border transition-colors"
              >
                {/* Cabeçalho da Categoria Pai */}
                <div className="px-4 py-3.5 border-b border-border/40 bg-white/[0.02] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-2.5 h-9 rounded-md shrink-0"
                      style={{ backgroundColor: getDefaultColor(root) }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm sm:text-base font-extrabold text-foreground truncate">
                          {root.nome}
                        </h3>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                            root.tipo === TipoCategoria.RECEITA
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                              : "border-red-500/30 bg-red-500/10 text-red-400"
                          )}
                        >
                          {TIPO_CATEGORIA_LABELS[root.tipo]}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-muted-foreground mt-0.5">
                        {subs.length}{" "}
                        {subs.length === 1 ? "subcategoria" : "subcategorias"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openCreateSub(root)}
                      className="h-7 px-2.5 text-[11px] font-bold border-border/60 bg-white/5 hover:bg-primary hover:text-primary-foreground hover:border-primary"
                      title={`Adicionar subcategoria em ${root.nome}`}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Sub
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(root)}
                      className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-white/10"
                      title="Editar categoria"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(root)}
                      className="h-7 w-7 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                      title="Excluir categoria"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Subcategorias */}
                <div className="p-3.5 space-y-2">
                  {subs.length === 0 ? (
                    <p className="text-xs text-muted-foreground/70 px-1 py-1">
                      Nenhuma subcategoria vinculada. Clique em{" "}
                      <strong className="text-foreground/80">+ Sub</strong> para detalhar.
                    </p>
                  ) : (
                    subs.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border/40 bg-white/[0.025] px-3 py-2 hover:bg-white/[0.04] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: getDefaultColor(sub) }}
                          />
                          <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                            {sub.nome}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(sub)}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-white/10"
                            title="Editar subcategoria"
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(sub)}
                            className="h-7 w-7 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                            title="Excluir subcategoria"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}

            {/* Eventuais órfãs */}
            {hierarchyGroups.orphans.length > 0 && (
              <div className="glass-panel rounded-2xl border border-border/55 overflow-hidden">
                <div className="px-4 py-3 border-b border-border/40 bg-white/[0.02]">
                  <h3 className="text-sm font-extrabold text-foreground">
                    Outras Subcategorias
                  </h3>
                </div>
                <div className="p-3.5 space-y-2">
                  {hierarchyGroups.orphans.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/40 bg-white/[0.025] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: getDefaultColor(sub) }}
                        />
                        <span className="text-sm font-semibold text-foreground truncate">
                          {sub.nome}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(sub)}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(sub)}
                          className="h-7 w-7 text-muted-foreground hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Criar / Editar */}
      <CategoriaFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditingId(null);
            setInitialFormData(undefined);
          }
        }}
        editingId={editingId}
        initialData={initialFormData}
      />

      {/* Modal Confirmar Exclusão */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="glass-panel border-border/50 sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-foreground">Excluir Categoria</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir{" "}
              <strong className="text-foreground">{deleteTarget?.nome}</strong>? Esta
              ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="border-border/50"
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
