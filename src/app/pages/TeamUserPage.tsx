import { useMutation, useQuery_experimental } from "convex/react";
import { ConvexError } from "convex/values";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState } from "@/components/ErrorState";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { PermissionLevelSelector } from "@/components/PermissionLevelSelector";
import { PermissionSummary } from "@/components/PermissionSummary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/auth-errors";
import { moduleMapToPermissions } from "@/lib/permission-map";
import type { ModulePermissionMap } from "@/lib/permissions";
import { usePermissions } from "@/hooks/usePermissions";

/**
 * O `notFound` do backend chega como `ConvexError` com `code: "NOT_FOUND"`.
 * So ele vira "membro nao encontrado"; falha de rede ou de servidor e outra
 * coisa e nao pode se passar por ausencia do vinculo.
 */
function isNotFoundError(error: Error): boolean {
  if (!(error instanceof ConvexError)) {
    return false;
  }
  const data: unknown = error.data;
  return typeof data === "object" && data !== null && "code" in data && data.code === "NOT_FOUND";
}

/**
 * A ficha de um vinculo desta ONG (issue #22). O que se edita aqui e do
 * vinculo — permissoes locais e a desativacao dele; nome e telefone sao da
 * conta, que a ONG nao altera nem desativa.
 */
export function TeamUserPage() {
  const { userId = "" } = useParams();
  const navigate = useNavigate();
  const { can, canAny, user: currentUser } = usePermissions();
  const updatePermissions = useMutation(api.users.updatePermissions);
  const deactivate = useMutation(api.users.deactivate);
  const setVeterinario = useMutation(api.users.setVeterinario);
  const [savingVeterinario, setSavingVeterinario] = useState(false);

  const ficha = useQuery_experimental({
    query: api.users.get,
    args:
      canAny(["users.invite", "users.manage_permissions"]) && userId
        ? { userId: userId as Id<"users"> }
        : "skip",
  });
  const user = ficha.status === "success" ? ficha.data : undefined;

  const [moduleMap, setModuleMap] = useState<ModulePermissionMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const effectiveMap = moduleMap ?? user?.moduleMap ?? null;
  const permissions = useMemo(
    () => (effectiveMap ? moduleMapToPermissions(effectiveMap) : []),
    [effectiveMap],
  );

  if (!canAny(["users.invite", "users.manage_permissions"])) {
    return <PermissionDenied />;
  }

  // Membro de outra ONG e membro inexistente chegam aqui do mesmo jeito: o
  // backend nao distingue os dois, e a tela tambem nao.
  if (ficha.status === "error" && isNotFoundError(ficha.error)) {
    return (
      <ErrorState
        description="Esta pessoa não tem vínculo com esta ONG."
        title="Membro não encontrado"
      />
    );
  }

  if (ficha.status === "error") {
    return (
      <ErrorState
        description="Verifique a conexão e tente de novo em instantes."
        title="Não foi possível carregar a ficha"
      />
    );
  }

  if (user === undefined) {
    return <LoadingSkeleton rows={4} />;
  }

  const handleSave = async () => {
    if (!can("users.manage_permissions") || !effectiveMap) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await updatePermissions({ userId: user._id, permissions });
      setModuleMap(null);
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Não foi possível salvar as permissões."));
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async () => {
    setLoading(true);
    setError(null);
    try {
      await deactivate({ userId: user._id });
      setConfirmDeactivate(false);
      void navigate("/team");
    } catch (deactivateError) {
      setError(getErrorMessage(deactivateError, "Não foi possível desativar o vínculo."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        description={user.email}
        title={user.nome}
        actions={
          <Badge
            className={
              user.ativo ? "bg-success/12 text-success" : "bg-muted text-muted-foreground"
            }
            variant="secondary"
          >
            {user.ativo ? "Vínculo ativo" : "Vínculo inativo"}
          </Badge>
        }
      />

      <dl className="grid gap-1 text-sm">
        <div>
          <dt className="inline text-muted-foreground">Instituição:</dt>{" "}
          <dd className="inline font-medium">{user.organizacao}</dd>
        </div>
        {user.telefone ? (
          <div>
            <dt className="inline text-muted-foreground">Telefone:</dt>{" "}
            <dd className="inline font-medium">{user.telefone}</dd>
          </div>
        ) : null}
      </dl>
      <p className="text-sm text-muted-foreground">
        Nome e telefone são da conta da pessoa e não se editam aqui. O que esta ONG
        controla é o vínculo: as permissões e se ele está ativo.
      </p>

      {can("users.manage_permissions") ? (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-sm font-medium transition-colors has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground">
          <input
            checked={user.veterinario}
            className="accent-primary"
            disabled={savingVeterinario}
            onChange={async (event) => {
              setSavingVeterinario(true);
              try {
                await setVeterinario({ userId: user._id, veterinario: event.target.checked });
              } finally {
                setSavingVeterinario(false);
              }
            }}
            type="checkbox"
          />
          Veterinário (aparece no seletor de responsável em atendimentos)
        </label>
      ) : null}

      {can("users.manage_permissions") && effectiveMap ? (
        <>
          <PermissionLevelSelector onChange={setModuleMap} value={effectiveMap} />
          <section className="border-t pt-5">
            <h2 className="mb-3 font-semibold">Resumo</h2>
            <PermissionSummary moduleMap={effectiveMap} />
          </section>
          <Button className="min-h-11" disabled={loading} onClick={() => void handleSave()} type="button">
            {loading ? "Salvando..." : "Salvar permissões"}
          </Button>
        </>
      ) : (
        user.moduleMap && <PermissionSummary moduleMap={user.moduleMap} />
      )}

      {can("users.deactivate") && user.ativo && user._id !== currentUser?._id ? (
        <Button
          className="min-h-11"
          onClick={() => setConfirmDeactivate(true)}
          type="button"
          variant="destructive"
        >
          Desativar vínculo
        </Button>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <Button asChild className="min-h-11" variant="outline">
        <Link to="/team">Voltar</Link>
      </Button>

      <ConfirmDialog
        confirmVariant="destructive"
        description="A pessoa perde o acesso a esta ONG. A conta da pessoa continua existindo, e nada muda fora desta organização."
        onConfirm={() => void handleDeactivate()}
        onOpenChange={setConfirmDeactivate}
        open={confirmDeactivate}
        title="Desativar vínculo"
      />
    </section>
  );
}
