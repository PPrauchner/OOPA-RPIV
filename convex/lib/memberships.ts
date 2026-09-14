import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Permission } from "../permissions";

type MembershipCtx = QueryCtx | MutationCtx;

export type NewMembership = {
  user_id: Id<"users">;
  organization_id: Id<"organizations">;
  permissions: readonly Permission[];
  ativo?: boolean;
  aceite?: Doc<"memberships">["aceite"];
  criado_por?: Id<"users">;
};

/**
 * Um vinculo so vale quando esta ativo **e** foi aceito pela pessoa: uma ONG
 * nao anexa a conta de alguem que ainda nao concordou.
 */
export function isMembershipEffective(membership: Doc<"memberships">): boolean {
  return membership.ativo && membership.aceite === "aceito";
}

export async function insertMembership(
  ctx: MutationCtx,
  input: NewMembership,
): Promise<Id<"memberships">> {
  const now = Date.now();
  const aceite = input.aceite ?? "aceito";

  return await ctx.db.insert("memberships", {
    user_id: input.user_id,
    organization_id: input.organization_id,
    permissions: [...input.permissions],
    ativo: input.ativo ?? true,
    aceite,
    aceito_em: aceite === "aceito" ? now : undefined,
    criado_em: now,
    criado_por: input.criado_por,
  });
}

export async function getMembership(
  ctx: MembershipCtx,
  userId: Id<"users">,
  organizationId: Id<"organizations">,
): Promise<Doc<"memberships"> | null> {
  return await ctx.db
    .query("memberships")
    .withIndex("by_user_and_organization", (q) =>
      q.eq("user_id", userId).eq("organization_id", organizationId),
    )
    .unique();
}

export async function listUserMemberships(
  ctx: MembershipCtx,
  userId: Id<"users">,
): Promise<Doc<"memberships">[]> {
  return await ctx.db
    .query("memberships")
    .withIndex("by_user", (q) => q.eq("user_id", userId))
    .collect();
}

export async function listActiveMemberships(
  ctx: MembershipCtx,
  userId: Id<"users">,
): Promise<Doc<"memberships">[]> {
  const memberships = await listUserMemberships(ctx, userId);
  return memberships.filter(isMembershipEffective);
}

/**
 * As contas ativas de uma ONG. A conta em si e global — quem diz que ela
 * pertence a esta organizacao e o vinculo efetivo, nao o texto livre de
 * `users.organizacao`.
 */
export type OrganizationMember = {
  user: Doc<"users">;
  permissions: Permission[];
};

/**
 * As contas ativas de uma ONG **com as permissoes do vinculo**. Quem precisa
 * das duas coisas le daqui: o vinculo ja foi carregado, e consulta-lo de novo
 * por conta seria uma ida ao banco por usuario.
 */
export async function listOrganizationMembers(
  ctx: MembershipCtx,
  organizationId: Id<"organizations">,
  limit?: number,
): Promise<OrganizationMember[]> {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_organization_and_active", (q) =>
      q.eq("organization_id", organizationId).eq("ativo", true),
    )
    .collect();

  const members: OrganizationMember[] = [];
  for (const membership of memberships) {
    if (!isMembershipEffective(membership)) {
      continue;
    }
    const user = await ctx.db.get("users", membership.user_id);
    if (user?.ativo) {
      members.push({ user, permissions: [...membership.permissions] });
    }
    if (limit !== undefined && members.length >= limit) {
      break;
    }
  }

  return members;
}

export async function listOrganizationUsers(
  ctx: MembershipCtx,
  organizationId: Id<"organizations">,
): Promise<Doc<"users">[]> {
  const members = await listOrganizationMembers(ctx, organizationId);
  return members.map((member) => member.user);
}

export async function resolveMembershipPermissions(
  ctx: MembershipCtx,
  userId: Id<"users">,
  organizationId: Id<"organizations">,
): Promise<Permission[]> {
  const membership = await getMembership(ctx, userId, organizationId);
  if (!membership || !isMembershipEffective(membership)) {
    return [];
  }
  return [...membership.permissions];
}

/**
 * A ONG ativa da sessao, enquanto o seletor de organizacao nao existe: o
 * vinculo efetivo mais antigo da conta. Quem tem um vinculo so — o caso de
 * hoje — entra direto nele.
 */
export async function resolveDefaultMembership(
  ctx: MembershipCtx,
  userId: Id<"users">,
): Promise<Doc<"memberships"> | null> {
  const memberships = await listActiveMemberships(ctx, userId);
  if (memberships.length === 0) {
    return null;
  }
  return memberships.reduce((oldest, membership) =>
    membership.criado_em < oldest.criado_em ? membership : oldest,
  );
}

/**
 * Tudo que a conta pode fazer somando os vinculos efetivos dela. Serve ao
 * disparo de notificacao, que hoje varre contas e nao uma ONG; a issue de
 * notificacoes por ONG troca isso pelos vinculos da organizacao.
 */
export async function resolveAccountPermissions(
  ctx: MembershipCtx,
  userId: Id<"users">,
): Promise<Permission[]> {
  const memberships = await listActiveMemberships(ctx, userId);
  const permissions = new Set<Permission>();
  for (const membership of memberships) {
    for (const permission of membership.permissions) {
      permissions.add(permission);
    }
  }
  return [...permissions];
}

export async function setMembershipPermissions(
  ctx: MutationCtx,
  membershipId: Id<"memberships">,
  permissions: readonly Permission[],
  atualizadoPor?: Id<"users">,
): Promise<void> {
  await ctx.db.patch(membershipId, {
    permissions: [...permissions],
    atualizado_em: Date.now(),
    atualizado_por: atualizadoPor,
  });
}
