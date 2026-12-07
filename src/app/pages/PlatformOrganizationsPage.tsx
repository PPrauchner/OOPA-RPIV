import { useAction, useMutation, useQuery } from "convex/react";
import { Building2Icon, MailIcon, PauseIcon, PlayIcon, PlusIcon, SendIcon, UserPlusIcon } from "lucide-react";
import { useState } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getErrorMessage } from "@/lib/auth-errors";
import { formatCnpj } from "@/lib/formatters";
import { maskPhone } from "@/lib/masks";
import { cn } from "@/lib/utils";
import { Email, Phone } from "../../../convex/domain/valueObjects";
import { validateRequired } from "@/lib/validations";

export function PlatformOrganizationsPage() {
  const { user, isLoading: userLoading } = useCurrentUser();
  const navigate = useNavigate();

  const isPlatformAdmin = Boolean(user?.platform_admin);
  const organizations = useQuery(
    api.platform.listOrganizations,
    isPlatformAdmin ? {} : "skip",
  );

  const inviteCoordinator = useAction(api.platform.inviteFirstCoordinator);
  const resendInvite = useAction(api.platform.resendFirstCoordinatorInvite);
  const suspend = useMutation(api.platform.suspendOrganization);
  const reactivate = useMutation(api.platform.reactivateOrganization);

  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [resendingOrgId, setResendingOrgId] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<{
    _id: Id<"organizations">;
    nome: string;
  } | null>(null);
  const [coordNome, setCoordNome] = useState("");
  const [coordEmail, setCoordEmail] = useState("");
  const [coordTelefone, setCoordTelefone] = useState("");
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  async function handleSuspend(organizationId: Id<"organizations">) {
    await suspend({ organizationId });
  }

  async function handleReactivate(organizationId: Id<"organizations">) {
    await reactivate({ organizationId });
  }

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

  const handleOpenInviteDialog = (org: { _id: Id<"organizations">; nome: string }) => {
    setSelectedOrg(org);
    setCoordNome("");
    setCoordEmail("");
    setCoordTelefone("");
    setInviteError(null);
    setDialogOpen(true);
  };

  const handleSendInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedOrg) return;

    const nomeErr = validateRequired(coordNome);
    if (nomeErr) {
      setInviteError("Informe o nome do coordenador.");
      return;
    }

    const emailErr = Email.validate(coordEmail);
    if (emailErr) {
      setInviteError(emailErr);
      return;
    }

    if (coordTelefone.trim() !== "") {
      const telErr = Phone.validate(coordTelefone);
      if (telErr) {
        setInviteError(telErr);
        return;
      }
    }

    setSubmittingInvite(true);
    setInviteError(null);
    try {
      await inviteCoordinator({
        organizationId: selectedOrg._id,
        nome: coordNome.trim(),
        email: coordEmail.trim(),
        telefone: coordTelefone.trim() || undefined,
      });

      setDialogOpen(false);
      setActionFeedback({
        type: "success",
        message: `Convite enviado com sucesso para ${coordEmail.trim()}!`,
      });
    } catch (error) {
      setInviteError(getErrorMessage(error, "Falha ao enviar convite do coordenador."));
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleResend = async (orgId: Id<"organizations">, email?: string) => {
    setResendingOrgId(orgId);
    setActionFeedback(null);
    try {
      await resendInvite({ organizationId: orgId });
      setActionFeedback({
        type: "success",
        message: email
          ? `Convite reenviado com sucesso para ${email}!`
          : "Convite reenviado com sucesso!",
      });
    } catch (error) {
      setActionFeedback({
        type: "error",
        message: getErrorMessage(error, "Falha ao reenviar convite."),
      });
    } finally {
      setResendingOrgId(null);
    }
  };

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

      {actionFeedback ? (
        <div
          className={cn(
            "flex items-center justify-between rounded-lg p-3 text-sm",
            actionFeedback.type === "success"
              ? "bg-success/10 text-success border border-success/20"
              : "bg-destructive/10 text-destructive border border-destructive/20",
          )}
          role="alert"
        >
          <span>{actionFeedback.message}</span>
          <button
            className="text-xs font-semibold underline hover:opacity-80"
            onClick={() => setActionFeedback(null)}
            type="button"
          >
            Fechar
          </button>
        </div>
      ) : null}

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
                    Primeiro Coordenador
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
                      {org.cnpj ? formatCnpj(org.cnpj) : "—"}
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
                      {org.coordenador?.status === "ativo" ? (
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              className="bg-success/15 text-success hover:bg-success/20"
                              variant="secondary"
                            >
                              Ativo
                            </Badge>
                            <span className="font-medium text-foreground text-xs">
                              {org.coordenador.nome}
                            </span>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {org.coordenador.email}
                          </span>
                        </div>
                      ) : org.coordenador?.status === "pendente" ||
                        org.coordenador?.status === "expirado" ? (
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                className={
                                  org.coordenador.status === "expirado"
                                    ? "bg-destructive/15 text-destructive hover:bg-destructive/20"
                                    : "bg-warning/15 text-warning hover:bg-warning/20"
                                }
                                variant="secondary"
                              >
                                {org.coordenador.status === "expirado" ? "Expirado" : "Pendente"}
                              </Badge>
                              <span className="text-xs text-foreground font-medium">
                                {org.coordenador.email}
                              </span>
                            </div>
                            {org.coordenador.nome ? (
                              <span className="text-[11px] text-muted-foreground mt-0.5">
                                {org.coordenador.nome}
                              </span>
                            ) : null}
                          </div>
                          <Button
                            disabled={resendingOrgId === org._id}
                            onClick={() => void handleResend(org._id, org.coordenador?.email)}
                            size="sm"
                            variant="outline"
                          >
                            <SendIcon aria-hidden="true" className="size-3.5 mr-1" />
                            {resendingOrgId === org._id ? "Reenviando..." : "Reenviar"}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Não convidado</span>
                          <Button
                            onClick={() => handleOpenInviteDialog(org)}
                            size="sm"
                            variant="outline"
                          >
                            <UserPlusIcon aria-hidden="true" className="size-3.5 mr-1" />
                            Convidar
                          </Button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      {org.situacao === "ativa" ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button className="gap-1.5 text-destructive hover:text-destructive" size="sm" variant="ghost">
                              <PauseIcon aria-hidden="true" className="size-3.5" />
                              Suspender
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Suspender {org.nome}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Os membros não conseguirão acessar a plataforma enquanto a organização estiver suspensa.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => void handleSuspend(org._id)}>
                                Suspender
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : (
                        <Button className="gap-1.5 text-success hover:text-success" onClick={() => void handleReactivate(org._id)} size="sm" variant="ghost">
                          <PlayIcon aria-hidden="true" className="size-3.5" />
                          Reativar
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convidar Primeiro Coordenador</DialogTitle>
            <DialogDescription>
              Envie um convite com perfil de Administrador da ONG ({selectedOrg?.nome}) para o responsável gerenciar a equipe e operar a organização.
            </DialogDescription>
          </DialogHeader>

          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(event) => void handleSendInvite(event)}
          >
            {inviteError ? (
              <div
                className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                role="alert"
              >
                {inviteError}
              </div>
            ) : null}

            <Field
              id="coordNome"
              label="Nome do Coordenador"
              onChange={(val) => {
                setCoordNome(val);
                setInviteError(null);
              }}
              placeholder="Ex: Maria da Silva"
              required
              value={coordNome}
            />

            <Field
              id="coordEmail"
              label="Email do Coordenador"
              onChange={(val) => {
                setCoordEmail(val);
                setInviteError(null);
              }}
              placeholder="coordenador@ong.org"
              required
              type="email"
              validate={(val) => (val.trim() ? Email.validate(val) : null)}
              value={coordEmail}
            />

            <Field
              id="coordTelefone"
              label="Telefone (opcional)"
              mask={maskPhone}
              onChange={(val) => {
                setCoordTelefone(val);
                setInviteError(null);
              }}
              placeholder="(00) 00000-0000"
              validate={(val) => (val.trim() ? Phone.validate(val) : null)}
              value={coordTelefone}
            />

            <DialogFooter>
              <Button
                disabled={submittingInvite}
                onClick={() => setDialogOpen(false)}
                type="button"
                variant="outline"
              >
                Cancelar
              </Button>
              <Button disabled={submittingInvite} type="submit">
                <MailIcon aria-hidden="true" className="size-4 mr-1.5" />
                {submittingInvite ? "Enviando..." : "Enviar Convite"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
