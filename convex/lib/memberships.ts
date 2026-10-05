import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Permission } from "../permissions";
import { isOrganizationOperational } from "./organizations";

type MembershipCtx = QueryCtx | MutationCtx;

export type NewMembership = {
  user_id: Id<"users">;
  organization_id: Id<"organizations">;
  permissions: readonly Permission[];
  ativo?: boolean;
  aceite?: Doc<"memberships">["aceite"];
  criado_por?: Id<"users">;
  /**
   * Preferencia de alerta de resgate nesta ONG (issue #25). Omitir e o normal:
   * vinculo novo nasce recebendo alerta, e so deixa de receber quando a pessoa
   * desligar — desligar numa ONG nao alcanca as outras.
   */
  receber_alertas_resgate?: boolean;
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
    receber_alertas_resgate: input.receber_alertas_resgate,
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

/**
 * A conta conta como membro desta ONG: vinculo efetivo **e** conta ativa — o
 * mesmo criterio de `listOrganizationMembers`, para uma conta so. Nem
 * `users.ativo` sozinho nem o texto livre de `users.organizacao` dizem isso: a
 * conta segue ativa depois que a pessoa sai da ONG (issue #22).
 */
export async function isActiveOrganizationMember(
  ctx: MembershipCtx,
  user: Doc<"users">,
  organizationId: Id<"organizations">,
): Promise<boolean> {
  if (!user.ativo) {
    return false;
  }
  const membership = await getMembership(ctx, user._id, organizationId);
  return membership !== null && isMembershipEffective(membership);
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
  /**
   * O vinculo inteiro, e nao so as permissoes: o que e preferencia **desta**
   * ONG (alerta de resgate, issue #25) mora aqui, e quem dispara notificacao
   * precisa ler dele. Ja foi carregado para filtrar — devolve-lo nao custa
   * ida nenhuma ao banco.
   */
  membership: Doc<"memberships">;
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
      members.push({ user, permissions: [...membership.permissions], membership });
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

/** A ONG ativa da sessao, junto com o vinculo que a tornou ativa. */
export type ActiveMembership = {
  membership: Doc<"memberships">;
  organization: Doc<"organizations">;
};

/**
 * A ONG ativa da sessao, resolvida na autenticacao a partir dos vinculos da
 * conta. Sao tres filtros, nesta ordem:
 *
 * 1. o vinculo precisa ser **efetivo** — ativo e aceito (`isMembershipEffective`).
 *    Vinculo pendente e uma ONG que convidou a pessoa e ainda nao teve
 *    resposta; vinculo desativado e uma de onde ela saiu. Nenhum dos dois e
 *    lugar para operar;
 * 2. a **ONG** precisa estar operante (`isOrganizationOperational`). ONG
 *    suspensa nao abre sessao de trabalho;
 * 3. sobrando mais de uma candidata, vence a que a pessoa **escolheu** no
 *    seletor (`users.active_organization_id`, issue #24); sem escolha — ou com
 *    uma escolha que nao passa nos dois filtros acima — vale a do vinculo mais
 *    antigo.
 *
 * A escolha e preferencia, nao permissao: ela so reordena candidatas que ja
 * passaram pelos filtros. Um campo apontando para ONG de onde a pessoa saiu,
 * para ONG suspensa ou para ONG onde ela nunca teve vinculo simplesmente nao
 * encontra candidata, e a resolucao segue como se nao houvesse escolha.
 *
 * Quem tem um vinculo efetivo so — o caso de hoje — entra direto nele, sem
 * etapa adicional. Quem nao tem nenhum fica **sem ONG ativa**: a conta existe
 * e entra, e nenhuma acao de dominio funciona, porque `requireMembership`
 * recusa. Nao ha estado intermediario inventado aqui.
 *
 * Uma ONG suspensa e simplesmente **filtrada** da resolucao, em vez de travar
 * a sessao inteira: quem tem vinculo com ela e com outra, ativa, entra na
 * ativa — inclusive quando era ela a escolhida.
 *
 * Recebe o **documento** da conta, e nao o `Id`: quem chama na autenticacao
 * (`getCurrentUser`) ja o carregou, e relê-lo aqui custaria uma ida ao banco
 * em toda requisicao autenticada.
 */
export async function resolveActiveMembership(
  ctx: MembershipCtx,
  user: Doc<"users">,
): Promise<ActiveMembership | null> {
  const candidatas = await listEligibleMemberships(ctx, user._id);

  if (candidatas.length === 0) {
    return null;
  }

  const escolhida = candidatas.find(
    (candidata) => candidata.organization._id === user.active_organization_id,
  );
  if (escolhida) {
    return escolhida;
  }

  return candidatas.reduce((maisAntiga, candidata) =>
    candidata.membership.criado_em < maisAntiga.membership.criado_em
      ? candidata
      : maisAntiga,
  );
}

/**
 * As ONGs em que a conta **pode** operar: vinculo efetivo e organizacao
 * operante. E a candidatura, nao a escolha — quem escolhe entre elas e
 * `resolveActiveMembership`, e e esta mesma lista que o seletor da #24 mostra
 * e a que a troca valida. Os tres lugares partilham o filtro de proposito:
 * dois filtros que divergem sao um seletor que oferece uma ONG onde a sessao
 * nao entra.
 */
export async function listEligibleMemberships(
  ctx: MembershipCtx,
  userId: Id<"users">,
): Promise<ActiveMembership[]> {
  const memberships = await listActiveMemberships(ctx, userId);

  const candidatas: ActiveMembership[] = [];
  for (const membership of memberships) {
    const organization = await ctx.db.get("organizations", membership.organization_id);
    if (organization && isOrganizationOperational(organization)) {
      candidatas.push({ membership, organization });
    }
  }

  return candidatas;
}

/**
 * So o vinculo da ONG ativa. Existe para quem nao precisa do documento da
 * organizacao junto — a resolucao e a mesma, em um lugar so.
 */
export async function resolveDefaultMembership(
  ctx: MembershipCtx,
  userId: Id<"users">,
): Promise<Doc<"memberships"> | null> {
  const user = await ctx.db.get("users", userId);
  if (!user) {
    return null;
  }

  const ativa = await resolveActiveMembership(ctx, user);
  return ativa?.membership ?? null;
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
