import { getAuthUserId } from "@convex-dev/auth/server";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { forbidden, unauthenticated, userInactive } from "../errors";
import { hasAnyPermission, hasPermission, type Permission } from "../permissions";
import { isMembershipEffective, resolveActiveMembership } from "./memberships";

type AuthCtx = QueryCtx | MutationCtx;

/**
 * A ONG ativa da sessao e o vinculo que a tornou ativa — **ou os dois, ou
 * nenhum**. A uniao discriminada faz o compilador garantir o que antes era
 * promessa de comentario: estreitar um dos campos estreita o outro junto, e
 * nao ha como construir um objeto com so metade do par.
 *
 * E o mesmo argumento do ADR 0001 para permanecer no Convex — "o compilador
 * impede". Onde o invariante e do contexto de ONG, vale aplica-lo.
 */
export type SessionOrg =
  | { membership: Doc<"memberships">; organization: Doc<"organizations"> }
  | { membership: null; organization: null };

/** O par ja resolvido: a sessao tem ONG ativa. */
export type ActiveSessionOrg = Extract<SessionOrg, { membership: Doc<"memberships"> }>;

/**
 * A conta autenticada com a **ONG ativa** da sessao e o vinculo que a tornou
 * ativa. Permissao e do vinculo, nao da conta: sem vinculo efetivo a conta
 * existe, entra, e nao pode nada dentro de ONG nenhuma.
 *
 * Quem resolve o par e `resolveActiveMembership`, que ja filtra vinculo
 * pendente, vinculo desativado e ONG suspensa.
 */
export type AuthenticatedUser = Doc<"users"> & {
  permissions: Permission[];
} & SessionOrg;

export async function getCurrentUser(ctx: AuthCtx): Promise<AuthenticatedUser> {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw unauthenticated();
  }

  const user = await ctx.db.get("users", userId);
  if (!user) {
    throw unauthenticated();
  }

  if (!user.ativo) {
    throw userInactive();
  }

  const ativa = await resolveActiveMembership(ctx, user);

  // Montado por ramo, e nao campo a campo: e o que faz o objeto habitar um dos
  // dois lados da uniao em vez de dois `| null` independentes.
  const sessionOrg: SessionOrg = ativa
    ? { membership: ativa.membership, organization: ativa.organization }
    : { membership: null, organization: null };

  return {
    ...user,
    ...sessionOrg,
    permissions: ativa ? [...ativa.membership.permissions] : [],
  };
}

export async function requireActiveUser(ctx: AuthCtx): Promise<AuthenticatedUser> {
  return await getCurrentUser(ctx);
}

/**
 * O administrador da plataforma (ADR 0001 / D03): opera o console da
 * plataforma fora de qualquer vinculo de ONG.
 */
export async function requirePlatformAdmin(ctx: AuthCtx): Promise<Doc<"users">> {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw unauthenticated();
  }

  const user = await ctx.db.get("users", userId);
  if (!user) {
    throw unauthenticated();
  }

  if (!user.ativo) {
    throw userInactive();
  }

  if (!user.platform_admin) {
    throw forbidden("Apenas administradores da plataforma têm acesso a este recurso.");
  }

  return user;
}

export function requirePermission(
  user: AuthenticatedUser,
  permission: Permission,
): void {
  if (!hasPermission(user.permissions, permission)) {
    throw forbidden();
  }
}

export function requireAnyPermission(
  user: AuthenticatedUser,
  permissions: readonly Permission[],
): void {
  if (!hasAnyPermission(user.permissions, permissions)) {
    throw forbidden();
  }
}

/**
 * O par da ONG ativa da sessao. Sem ele nao ha sessao de trabalho — e o caso
 * de quem nao tem vinculo efetivo nenhum, e o de quem so tem vinculo com ONG
 * suspensa.
 *
 * Uma checagem so entrega os dois: pela uniao, negar `membership` nega
 * `organization` junto. Quem precisa de um lado so continua usando
 * `requireMembership`/`requireOrganization`, que delegam para ca.
 */
export function requireSessionOrg(user: AuthenticatedUser): ActiveSessionOrg {
  if (!user.membership) {
    throw forbidden();
  }
  return { membership: user.membership, organization: user.organization };
}

/**
 * A ONG em que a conta esta operando. Sem vinculo efetivo nao ha ONG ativa, e
 * nenhuma acao de dominio faz sentido.
 */
export function requireMembership(user: AuthenticatedUser): Doc<"memberships"> {
  return requireSessionOrg(user).membership;
}

/**
 * A ONG ativa da sessao. Sem ela nao ha sessao de trabalho — e o caso de quem
 * nao tem vinculo efetivo nenhum, e o de quem so tem vinculo com ONG suspensa.
 */
export function requireOrganization(user: AuthenticatedUser): Doc<"organizations"> {
  return requireSessionOrg(user).organization;
}

/**
 * A ONG em que toda escrita e toda listagem desta requisicao acontece. E o
 * valor que vai para o campo `organization_id` do documento e para a primeira
 * coluna de todo indice de dominio.
 */
export function requireOrganizationId(user: AuthenticatedUser): Id<"organizations"> {
  return requireMembership(user).organization_id;
}

export function hasTeamAccess(permissions: readonly string[]): boolean {
  return hasAnyPermission(permissions, [
    "users.invite",
    "users.manage_permissions",
    "users.deactivate",
  ]);
}

/**
 * Quantos vinculos efetivos daquela ONG ainda abrem a tela de Equipe. A conta
 * pode estar ativa e mesmo assim nao contar: quem decide e o vinculo.
 */
export async function countActiveTeamManagers(
  ctx: MutationCtx,
  organizationId: Doc<"memberships">["organization_id"],
): Promise<number> {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_organization_and_active", (q) =>
      q.eq("organization_id", organizationId).eq("ativo", true),
    )
    .collect();

  let count = 0;
  for (const membership of memberships) {
    if (!isMembershipEffective(membership) || !hasTeamAccess(membership.permissions)) {
      continue;
    }
    const user = await ctx.db.get("users", membership.user_id);
    if (user?.ativo) {
      count += 1;
    }
  }

  return count;
}
