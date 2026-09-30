import { usePaginatedQuery_experimental, useQuery_experimental } from "convex/react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { FilterBar } from "@/components/FilterBar";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/hooks/usePermissions";

/**
 * A equipe e a lista de **vinculos** desta ONG, nao de contas: cada ficha mostra
 * a situacao do vinculo com esta organizacao, e so dela (issue #22).
 *
 * As consultas usam a forma de objeto do Convex, que devolve o erro em vez de
 * lanca-lo — e o que deixa a tela mostrar o estado de erro sem error boundary.
 */
export function TeamPage() {
  const { canAny } = usePermissions();
  const [search, setSearch] = useState("");
  const [ativo, setAtivo] = useState<"all" | "active" | "inactive">("all");
  const [organizacao, setOrganizacao] = useState("");

  const canView = canAny(["users.invite", "users.manage_permissions"]);

  const organizations = useQuery_experimental({
    query: api.users.listOrganizations,
    args: canView ? {} : "skip",
  });

  const team = usePaginatedQuery_experimental({
    query: api.users.list,
    args: canView
      ? {
          search: search || undefined,
          ativo: ativo === "all" ? undefined : ativo === "active",
          organizacao: organizacao || undefined,
        }
      : "skip",
    initialNumItems: 25,
  });

  if (!canView) {
    return <PermissionDenied />;
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        actions={
          <Button asChild className="min-h-11">
            <Link to="/team/invite">Convidar usuário</Link>
          </Button>
        }
        description="Quem tem vínculo com esta ONG: convites, permissões e desativação do vínculo."
        title="Equipe"
      />

      <FilterBar>
        <div className="flex min-w-48 flex-1 flex-col gap-2">
          <Label htmlFor="search">Buscar</Label>
          <Input
            id="search"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Nome ou email"
            value={search}
          />
        </div>
        <div className="flex min-w-40 flex-col gap-2">
          <Label htmlFor="ativo">Status</Label>
          <select
            className="h-11 w-full appearance-none rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            id="ativo"
            onChange={(event) => setAtivo(event.target.value as typeof ativo)}
            value={ativo}
          >
            <option value="all">Todos</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
          </select>
        </div>
        <div className="flex min-w-48 flex-col gap-2">
          <Label htmlFor="organizacao">Organização</Label>
          <select
            className="h-11 w-full appearance-none rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            id="organizacao"
            onChange={(event) => setOrganizacao(event.target.value)}
            value={organizacao}
          >
            <option value="">Todas</option>
            {(organizations.status === "success" ? organizations.data : []).map((org) => (
              <option key={org} value={org}>
                {org}
              </option>
            ))}
          </select>
        </div>
      </FilterBar>

      {team.status === "error" ? (
        <ErrorState
          description="Verifique a conexão e tente de novo em instantes."
          title="Não foi possível carregar a equipe"
        />
      ) : team.data === undefined ? (
        <LoadingSkeleton rows={4} />
      ) : team.data.length === 0 ? (
        <EmptyState
          description="Ajuste os filtros ou convide o primeiro membro da equipe."
          title="Nenhum membro encontrado"
        />
      ) : (
        <div className="grid gap-3">
          {team.data.map((user) => (
            <Link
              className="flex items-start gap-3.5 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-ring/40 hover:bg-accent/30"
              key={user._id}
              to={`/team/${user._id}`}
            >
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary font-heading text-base font-bold text-secondary-foreground"
              >
                {user.nome.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{user.nome}</span>
                <span className="block truncate text-sm text-muted-foreground">{user.email}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {user.organizacao}
                </span>
              </span>
              <Badge
                className={
                  user.ativo ? "bg-success/12 text-success" : "bg-muted text-muted-foreground"
                }
                variant="secondary"
              >
                {user.ativo ? "Vínculo ativo" : "Vínculo inativo"}
              </Badge>
            </Link>
          ))}
          {team.canLoadMore ? (
            <Button className="min-h-11 self-start" onClick={() => team.loadMore(25)} variant="outline">
              Carregar mais
            </Button>
          ) : null}
          {team.status === "pending" ? <LoadingSkeleton rows={2} /> : null}
        </div>
      )}
    </section>
  );
}
