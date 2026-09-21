import { useQuery } from "convex/react";
import { Building2Icon, ExternalLinkIcon, PlusIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { maskCnpj } from "@/lib/masks";

export function PlatformOrganizationsPage() {
  const { user, isLoading: userLoading } = useCurrentUser();
  const navigate = useNavigate();

  const isPlatformAdmin = Boolean(user?.platform_admin);
  const organizations = useQuery(
    api.platform.listOrganizations,
    isPlatformAdmin ? {} : "skip",
  );

  if (!userLoading && !isPlatformAdmin) {
    return (
      <PermissionDenied message="Apenas administradores da plataforma têm acesso a este console." />
    );
  }

  if (userLoading || organizations === undefined) {
    return (
      <section className="flex flex-col gap-6">
        <PageHeader
          description="Gerencie as organizações cadastradas na plataforma."
          title="Organizações"
        />
        <LoadingSkeleton rows={5} />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        actions={
          <Button asChild className="min-h-11">
            <Link to="/platform/organizations/new">
              <PlusIcon aria-hidden="true" className="size-4" />
              Nova Organização
            </Link>
          </Button>
        }
        description="Organizações cadastradas, seus identificadores públicos (slug) e situação operacional."
        title="Organizações"
      />

      {organizations.length === 0 ? (
        <EmptyState
          actionLabel="Nova Organização"
          description="Cadastre a primeira organização para disponibilizar o canal público e os acessos da ONG."
          icon={<Building2Icon aria-hidden="true" className="size-6" />}
          onAction={() => navigate("/platform/organizations/new")}
          title="Nenhuma organização cadastrada"
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 sm:px-6" scope="col">
                    Nome
                  </th>
                  <th className="px-4 py-3 sm:px-6" scope="col">
                    Slug (Portal Público)
                  </th>
                  <th className="px-4 py-3 sm:px-6" scope="col">
                    Cidade
                  </th>
                  <th className="px-4 py-3 sm:px-6" scope="col">
                    CNPJ
                  </th>
                  <th className="px-4 py-3 sm:px-6" scope="col">
                    Situação
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {organizations.map((org) => (
                  <tr className="hover:bg-muted/30 transition-colors" key={org._id}>
                    <td className="px-4 py-4 sm:px-6">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">{org.nome}</span>
                        {org.email ? (
                          <span className="text-xs text-muted-foreground">{org.email}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                        <code className="rounded bg-muted px-1.5 py-0.5 text-foreground font-semibold">
                          {org.slug}
                        </code>
                        <span className="text-[11px] text-muted-foreground hidden md:inline">
                          (/o/{org.slug}/denuncia)
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4 sm:px-6 text-foreground">{org.cidade}</td>
                    <td className="px-4 py-4 sm:px-6 text-muted-foreground">
                      {org.cnpj ? maskCnpj(org.cnpj) : "—"}
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      <Badge
                        className={
                          org.situacao === "ativa"
                            ? "bg-success/15 text-success hover:bg-success/20"
                            : "bg-destructive/15 text-destructive hover:bg-destructive/20"
                        }
                        variant="secondary"
                      >
                        {org.situacao === "ativa" ? "Ativa" : "Suspensa"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
