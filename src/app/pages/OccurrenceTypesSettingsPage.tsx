import { useMutation, useQuery } from "convex/react";
import { useState } from "react";

import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { isReservedOccurrenceTypeName } from "../../../convex/lib/occurrenceTypeNames";
import { EmptyState } from "@/components/EmptyState";
import { FilterBar } from "@/components/FilterBar";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/hooks/usePermissions";
import { getErrorMessage } from "@/lib/auth-errors";
import { SEVERITY_LABELS } from "@/lib/domain-colors";

const CATEGORY_OPTIONS = [
  "rotina",
  "clinica",
  "risco",
  "legal",
  "adocao",
  "outro",
] as const;

const SEVERITY_OPTIONS = ["info", "baixa", "media", "alta"] as const;

type Categoria = Doc<"occurrence_types">["categoria"];

export function OccurrenceTypesSettingsPage() {
  const { can } = usePermissions();
  const [search, setSearch] = useState("");
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState<Categoria>("rotina");
  const [requerFoto, setRequerFoto] = useState(false);
  const [gravidadePadrao, setGravidadePadrao] =
    useState<(typeof SEVERITY_OPTIONS)[number]>("info");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<Id<"occurrence_types"> | null>(null);
  // Tipo usado pelo sistema (achado pelo nome): nome e categoria ficam travados,
  // a mesma regra que o backend aplica em `occurrenceTypes.update`.
  const [editingReserved, setEditingReserved] = useState(false);

  const types = useQuery(
    api.occurrenceTypes.list,
    can("occurrence_types.manage") ? { search: search || undefined } : "skip",
  );
  const createType = useMutation(api.occurrenceTypes.create);
  const updateType = useMutation(api.occurrenceTypes.update);
  const setActive = useMutation(api.occurrenceTypes.setActive);

  if (!can("occurrence_types.manage")) {
    return <PermissionDenied />;
  }

  const resetForm = () => {
    setEditingId(null);
    setEditingReserved(false);
    setNome("");
    setCategoria("rotina");
    setRequerFoto(false);
    setGravidadePadrao("info");
  };

  const startEdit = (type: NonNullable<typeof types>[number]) => {
    setError(null);
    setEditingId(type._id);
    setEditingReserved(isReservedOccurrenceTypeName(type.nome));
    setNome(type.nome);
    setCategoria(type.categoria);
    setRequerFoto(type.requer_foto);
    setGravidadePadrao(type.gravidade_padrao);
  };

  // `denuncia_externa` existe no domínio, mas não é oferecida na criação. Ao
  // editar um tipo que já a usa, ela entra nas opções para o select mostrar o
  // valor real em vez de trocá-lo em silêncio.
  const categoryOptions: readonly Categoria[] = (CATEGORY_OPTIONS as readonly Categoria[]).includes(
    categoria,
  )
    ? CATEGORY_OPTIONS
    : [...CATEGORY_OPTIONS, categoria];

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!nome.trim()) {
      setError("Informe o nome do tipo.");
      return;
    }

    const dados = {
      nome: nome.trim(),
      categoria,
      requer_foto: requerFoto,
      gravidade_padrao: gravidadePadrao,
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await updateType({ occurrenceTypeId: editingId, ...dados });
      } else {
        await createType(dados);
      }
      resetForm();
    } catch (submitError) {
      setError(
        getErrorMessage(
          submitError,
          editingId ? "Não foi possível salvar o tipo." : "Não foi possível criar o tipo.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (typeId: Id<"occurrence_types">, ativo: boolean) => {
    setError(null);
    try {
      await setActive({ occurrenceTypeId: typeId, ativo: !ativo });
    } catch (toggleError) {
      setError(getErrorMessage(toggleError, "Não foi possível atualizar o tipo."));
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        description="Catálogo de eventos do prontuário com permissão necessaria para criação."
        title="Tipos de ocorrência"
      />

      <form className="flex max-w-xl flex-col gap-3" onSubmit={(event) => void handleSubmit(event)}>
        <h3 className="font-semibold">{editingId ? "Editar tipo" : "Novo tipo"}</h3>
        {editingId ? (
          <p className="text-sm text-muted-foreground">
            A alteração vale só para esta organização.
          </p>
        ) : null}
        {editingReserved ? (
          <p className="text-sm text-muted-foreground">
            Este tipo é usado pelo sistema: nome e categoria não podem ser alterados.
          </p>
        ) : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="type-nome">Nome</Label>
          <Input
            disabled={editingReserved}
            id="type-nome"
            onChange={(event) => setNome(event.target.value)}
            value={nome}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="type-category">Categoria</Label>
            <select
              className="h-11 w-full appearance-none rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              disabled={editingReserved}
              id="type-category"
              onChange={(event) => setCategoria(event.target.value as Categoria)}
              value={categoria}
            >
              {categoryOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="type-severity">Gravidade padrao</Label>
            <select
              className="h-11 w-full appearance-none rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              id="type-severity"
              onChange={(event) =>
                setGravidadePadrao(event.target.value as (typeof SEVERITY_OPTIONS)[number])
              }
              value={gravidadePadrao}
            >
              {SEVERITY_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {SEVERITY_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm font-medium">
          <input
            checked={requerFoto}
            className="accent-primary"
            onChange={(event) => setRequerFoto(event.target.checked)}
            type="checkbox"
          />
          Exige foto
        </label>
        <div className="flex gap-2">
          <Button className="min-h-11 w-fit" disabled={submitting} type="submit">
            {submitting ? "Salvando..." : editingId ? "Salvar alterações" : "Criar tipo"}
          </Button>
          {editingId ? (
            <Button className="min-h-11 w-fit" onClick={resetForm} type="button" variant="outline">
              Cancelar
            </Button>
          ) : null}
        </div>
      </form>

      <FilterBar className="border-t pt-5">
        <div className="flex min-w-48 flex-1 flex-col gap-2">
          <Label htmlFor="type-search">Buscar</Label>
          <Input
            id="type-search"
            onChange={(event) => setSearch(event.target.value)}
            value={search}
          />
        </div>
      </FilterBar>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {types === undefined ? <LoadingSkeleton rows={4} /> : null}

      {types && types.length === 0 ? (
        <EmptyState description="Cadastre o primeiro tipo de ocorrência." title="Sem tipos" />
      ) : null}

      {types && types.length > 0 ? (
        <ul className="divide-y divide-border">
          {types.map((type) => (
            <li
              className="flex flex-col gap-3 py-3.5 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
              key={type._id}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{type.nome}</p>
                  <Badge variant="secondary">{type.categoria}</Badge>
                  <Badge variant="secondary">
                    {SEVERITY_LABELS[type.gravidade_padrao]}
                  </Badge>
                  <Badge
                    className={
                      type.ativo ? "bg-success/12 text-success" : "bg-muted text-muted-foreground"
                    }
                    variant="secondary"
                  >
                    {type.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                  {type.requer_foto ? <Badge variant="secondary">Exige foto</Badge> : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  Permissão de criação: {type.required_permission}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  aria-label={`Editar ${type.nome}`}
                  onClick={() => startEdit(type)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Editar
                </Button>
                <Button
                  onClick={() => void toggleActive(type._id, type.ativo)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {type.ativo ? "Desativar" : "Ativar"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
