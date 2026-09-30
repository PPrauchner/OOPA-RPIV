import { useMutation, useQuery } from "convex/react";
import { Building2Icon, PauseIcon, PlayIcon, PlusIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { EmptyState } from "@/components/EmptyState";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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

  const suspend = useMutation(api.platform.suspendOrganization);
  const reactivate = useMutation(api.platform.reactivateOrganization);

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

  async function handleSuspend(organizationId: Id<"organizations">) {
    await suspend({ organizationId });
  }

  async function handleReactivate(organizationId: Id<"organizations">) {
    await reactivate({ organizationId });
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
                  <th className="px-4 py-3 sm:px-6" scope="col">
                    Ação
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
                    <td className="px-4 py-4 sm:px-6">
                      {org.situacao === "ativa" ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              className="gap-1.5 text-destructive hover:text-destructive"
                              size="sm"
                              variant="ghost"
                            >
                              <PauseIcon aria-hidden="true" className="size-3.5" />
                              Suspender
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Suspender {org.nome}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Os membros não conseguirão acessar a plataforma enquanto a
                                organização estiver suspensa. Os dados são preservados e a ONG pode
                                ser reativada a qualquer momento.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                onClick={() => void handleSuspend(org._id)}
                              >
                                Suspender
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button className="gap-1.5 text-success hover:text-success" size="sm" variant="ghost">
                              <PlayIcon aria-hidden="true" className="size-3.5" />
                              Reativar
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Reativar {org.nome}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Os membros voltarão a conseguir acessar a plataforma normalmente.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => void handleReactivate(org._id)}
                              >
                                Reativar
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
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
