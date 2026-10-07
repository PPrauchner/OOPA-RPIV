import {
  createAccount,
  invalidateSessions,
  modifyAccountCredentials,
  retrieveAccount,
} from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
// Autenticação (ADR 0001): `me` não pode lançar quando a conta não tem
// vínculo ainda (é usada como "estou logado?"), `getInvitePreview`,
// `requestPasswordReset`, `getResetPreview` resolvem por token, antes de
// qualquer vínculo existir, e `activeOrganization`, `myOrganizations` e
// `setActiveOrganization` respondem *qual* é a ONG — são anteriores a uma ONG
// resolvida. Ficam de fora de `orgQuery`/`orgMutation` de
// propósito (ver o cabeçalho de convex/lib/orgFunctions.ts para as outras
// exceções declaradas). `internalQuery`/`internalMutation` servem às actions
// de convite e de reset, que não têm `ctx.db` e resolvem a ONG por token ou
// pelo ator antes de chamá-las.
// eslint-disable-next-line no-restricted-imports -- ver comentário acima
import { action, internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { recordAudit } from "./audit";
import { isValidEmail, organizationStatusValidator } from "./domainValidators";
import {
  conflict,
  forbidden,
  isUnauthenticated,
  notFound,
  tokenExpired,
  tokenUsed,
  validationError,
} from "./errors";
import {
  countActiveTeamManagers,
  getCurrentUser,
  hasTeamAccess,
  requireAnyPermission,
  requireMembership,
  requirePermission,
} from "./lib/auth";
import {
  getMembership,
  insertMembership,
  isMembershipEffective,
  listEligibleMemberships,
  listOrganizationUsers,
  listUserMemberships,
  resolveMembershipPermissions,
  setMembershipPermissions,
} from "./lib/memberships";
import { requireEmailConfig } from "./lib/emailConfig";
import { normalizePaginationOpts } from "./lib/pagination";
import { generateRawToken, hashToken, INVITE_TTL_MS, RESET_TTL_MS } from "./lib/tokens";
import {
  modulePermissionMapValidator,
  hasPermission,
  permissionValidator,
  permissionsToModuleMap,
  PERMISSION_CATALOG,
  type Permission,
} from "./permissions";

const userSummaryValidator = v.object({
  _id: v.id("users"),
  nome: v.string(),
  email: v.string(),
  telefone: v.optional(v.string()),
  organizacao: v.string(),
  ativo: v.boolean(),
  permissions: v.array(v.string()),
  moduleMap: modulePermissionMapValidator,
  ultimo_acesso_em: v.optional(v.number()),
  criado_em: v.number(),
  veterinario: v.boolean(),
  receber_alertas_resgate: v.boolean(),
  platform_admin: v.optional(v.boolean()),
});

/**
 * A ficha de quem ainda nao aceitou o convite: so o que a ONG digitou nele. A
 * conta por tras pode ser de alguem que ja usa a plataforma noutra ONG, e o
 * nome real, o telefone e o ultimo acesso dela diriam isso — antes de a pessoa
 * concordar em entrar nesta.
 */
async function toPendingUserSummary(
  ctx: QueryCtx,
  user: Doc<"users">,
  organizationId: Id<"organizations">,
) {
  const email = user.email ?? "";
  const invite = await ctx.db
    .query("user_invites")
    .withIndex("by_organization_and_email", (q) =>
      q.eq("organization_id", organizationId).eq("email", email),
    )
    .order("desc")
    .first();

  return {
    _id: user._id,
    nome: invite?.nome ?? email,
    email,
    telefone: invite?.telefone,
    organizacao: invite?.organizacao ?? "",
    ativo: false,
    permissions: [],
    moduleMap: permissionsToModuleMap([]),
    criado_em: invite?.criado_em ?? user._creationTime,
    veterinario: false,
    receber_alertas_resgate: true,
    platform_admin: false,
  };
}

/**
 * A ficha do usuario e sempre lida de dentro de uma ONG: as permissoes que
 * aparecem sao as do vinculo dele com **aquela** organizacao — e, desde a
 * issue #25, tambem a preferencia de alerta de resgate.
 *
 * O que e da conta (nome, telefone, marcacao de veterinario) acompanha a
 * pessoa entre ONGs e sai de `user`; o que e do vinculo sai de `vinculo`.
 */
async function toUserSummary(
  ctx: QueryCtx,
  user: Doc<"users">,
  organizationId: Id<"organizations"> | null,
) {
  const membership = organizationId
    ? await getMembership(ctx, user._id, organizationId)
    : null;
  if (organizationId && membership?.aceite === "pendente") {
    return await toPendingUserSummary(ctx, user, organizationId);
  }
  const vinculo = membership && isMembershipEffective(membership) ? membership : null;
  const permissions = vinculo ? [...vinculo.permissions] : [];

  return {
    _id: user._id,
    nome: user.nome,
    email: user.email ?? "",
    telefone: user.telefone,
    organizacao: user.organizacao,
    // Dentro de uma ONG, "ativo" e o vinculo: a conta e global e segue ativa na
    // outra organizacao depois de desativada aqui. Para admin da plataforma, segue
    // o status da conta (ele nao possui vinculo por desenho).
    ativo: user.ativo && (Boolean(user.platform_admin) || vinculo !== null),
    permissions,
    moduleMap: permissionsToModuleMap(permissions),
    // O acesso e da conta, e ela entra por qualquer vinculo. Para quem saiu
    // desta equipe, um acesso novo so pode ter sido noutra ONG — e o vinculo
    // alheio nao se revela (issue #22).
    ultimo_acesso_em: vinculo || !organizationId ? user.ultimo_acesso_em : undefined,
    criado_em: user.criado_em,
    veterinario: user.veterinario ?? false,
    // Do vinculo, nao da conta: sem vinculo com esta ONG nao ha preferencia
    // a mostrar, e o padrao opt-out responde "recebe".
    receber_alertas_resgate: vinculo?.receber_alertas_resgate ?? true,
    platform_admin: user.platform_admin ?? false,
  };
}

/**
 * "Conta existente", no convite, e conta que **ja tem senha**: e o que decide
 * se o aceite pede uma. A linha em `users` nao serve — o proprio convite a cria
 * antes de a pessoa aceitar, e o reconvite a encontraria ali sem credencial.
 */
async function hasPasswordCredential(ctx: QueryCtx, email: string): Promise<boolean> {
  const account = await ctx.db
    .query("authAccounts")
    .withIndex("providerAndAccountId", (q) =>
      q.eq("provider", "password").eq("providerAccountId", email),
    )
    .first();
  return account !== null;
}

/**
 * Se o aceite deste convite trata a conta como existente — entra com a senha
 * que ja tem, sem criar nem trocar nenhuma.
 *
 * `conta_existente` e uma foto do momento do convite, e a conta muda depois
 * dele (#88): dois convites emitidos antes do primeiro aceite nascem os dois
 * pedindo senha, e o segundo, aberto depois, trocaria em silencio a senha que
 * a pessoa ja usa em todas as ONGs — por fora do reset, sem TTL curto, sem
 * derrubar sessoes. Por isso o aceite recalcula: credencial **e** algum
 * vinculo que a pessoa ja aceitou. So a credencial nao basta, porque a
 * retentativa de um aceite que falhou depois de cria-la tem o unico vinculo
 * ainda pendente — e essa precisa poder redefinir a senha para concluir com o
 * mesmo link.
 *
 * "Ja aceitou", e nao "vale agora": quem saiu de todas as equipes, ou teve o
 * unico vinculo reconvidado, continua dona da senha que escolheu. Por isso o
 * reconvite preserva `aceito_em`, e e ele que conta aqui.
 */
async function isInviteForExistingAccount(
  ctx: QueryCtx,
  invite: Doc<"user_invites">,
  user: Doc<"users">,
): Promise<boolean> {
  if (invite.conta_existente === true) {
    return true;
  }
  if (!(await hasPasswordCredential(ctx, user.email ?? invite.email))) {
    return false;
  }
  const memberships = await listUserMemberships(ctx, user._id);
  return memberships.some(
    (membership) => membership.aceite === "aceito" || membership.aceito_em !== undefined,
  );
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validatePermissions(permissions: string[]): Permission[] {
  const allowed = new Set<string>(PERMISSION_CATALOG);
  for (const permission of permissions) {
    if (!allowed.has(permission)) {
      throw validationError(`Permissão inválida: ${permission}`);
    }
  }
  return permissions as Permission[];
}

const inviteArgs = {
  nome: v.string(),
  email: v.string(),
  organizacao: v.string(),
  telefone: v.optional(v.string()),
  permissionTemplateId: v.optional(v.id("permission_templates")),
  permissions: v.array(permissionValidator),
};

const inviteActorValidator = v.object({
  actorId: v.id("users"),
  organizationId: v.id("organizations"),
  permissions: v.array(permissionValidator),
});

export const me = query({
  args: {},
  returns: v.union(userSummaryValidator, v.null()),
  handler: async (ctx) => {
    try {
      const user = await getCurrentUser(ctx);
      return await toUserSummary(ctx, user, user.membership?.organization_id ?? null);
    } catch {
      return null;
    }
  },
});

/*
 * `activeOrganization` e `myOrganizations` devolvem valor vazio (`null` / `[]`)
 * so para quem esta sem sessao: a tela de login consulta antes de haver conta
 * alguma, e recusar ali seria erro onde nao ha nada de errado.
 *
 * Conta **desativada** nao entra nesse balde. A query nao mascara conta
 * desativada como ausencia de ONG: o erro sobe, e quem consumir consegue
 * distinguir os dois estados. Mostrar "sua conta foi desativada" na tela exige
 * mexer em `me` tambem, e isso fica para o item 6 da #73, junto da #29.
 */

const activeOrganizationValidator = v.object({
  _id: v.id("organizations"),
  nome: v.string(),
  slug: v.string(),
  situacao: organizationStatusValidator,
});

/**
 * A ONG ativa da sessao — o que o frontend precisa saber para se situar
 * (issue #17).
 *
 * A resolucao mora em `lib/memberships.ts` (`resolveActiveMembership`) e chega
 * aqui pronta pela autenticacao: vinculo pendente, vinculo desativado e ONG
 * suspensa ja foram filtrados. Esta query so publica o resultado.
 *
 * `null` significa **sem ONG ativa** — a conta existe e entra, e nenhuma acao
 * de dominio funciona. E o caso de quem nao tem vinculo efetivo nenhum e o de
 * quem so tem vinculo com ONG suspensa. Nao e erro: e o estado que a tela
 * precisa distinguir de "ainda carregando", e por isso a query responde em vez
 * de recusar.
 *
 * Fica em `users.ts`, entre os fluxos anteriores a uma ONG resolvida, e nao
 * num `orgQuery`: ela responde **qual** e a ONG ativa, entao usar o builder
 * aqui seria circular.
 *
 * A tela do seletor e a troca de organizacao sem logout sao da #24. Aqui nao
 * ha escolha: ha a ONG em que a sessao ja esta.
 */
export const activeOrganization = query({
  args: {},
  returns: v.union(activeOrganizationValidator, v.null()),
  handler: async (ctx) => {
    try {
      const user = await getCurrentUser(ctx);
      const organization = user.organization;
      if (!organization) {
        return null;
      }

      return {
        _id: organization._id,
        nome: organization.nome,
        slug: organization.slug,
        situacao: organization.situacao,
      };
    } catch (error) {
      if (isUnauthenticated(error)) {
        return null;
      }
      throw error;
    }
  },
});

const membershipOrganizationValidator = v.object({
  _id: v.id("organizations"),
  nome: v.string(),
  slug: v.string(),
});

/**
 * As ONGs em que a conta pode operar — o que o seletor da #24 lista.
 *
 * O filtro e o mesmo da resolucao da ONG ativa (`listEligibleMemberships`, em
 * `lib/memberships.ts`): vinculo efetivo e organizacao operante. Vinculo
 * pendente, vinculo de onde a pessoa saiu e ONG suspensa nao aparecem — o
 * seletor nao oferece porta em que a sessao nao entra.
 *
 * Devolve a lista inteira, inclusive quando ela tem um item so. Quem decide
 * **nao mostrar seletor nenhum** para quem tem um vinculo unico e a interface:
 * o backend responde o que e verdade, e esconder um conceito que nao diz
 * respeito aquela pessoa e decisao de tela.
 */
export const myOrganizations = query({
  args: {},
  returns: v.array(membershipOrganizationValidator),
  handler: async (ctx) => {
    try {
      const user = await getCurrentUser(ctx);
      const candidatas = await listEligibleMemberships(ctx, user._id);

      return candidatas
        .map(({ organization }) => ({
          _id: organization._id,
          nome: organization.nome,
          slug: organization.slug,
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    } catch (error) {
      // Mesmo criterio de `activeOrganization`: lista vazia e "sem sessao",
      // nao "conta desativada" — a query nao mascara um estado como o outro.
      if (isUnauthenticated(error)) {
        return [];
      }
      throw error;
    }
  },
});

/**
 * Troca a ONG ativa da sessao, sem novo login: atender duas organizacoes nao
 * pode custar duas autenticacoes.
 *
 * A escolha e gravada em `users.active_organization_id`, e nao no cliente,
 * porque todo o isolamento deriva do que o servidor resolve
 * (`resolveActiveMembership`, via `orgQuery`/`orgMutation`). Uma preferencia
 * guardada so no navegador nao
 * mudaria contexto nenhum, e seria contornavel.
 *
 * O alvo precisa estar entre as candidatas — vinculo efetivo e ONG operante.
 * Fora disso a recusa e sempre a mesma: ONG que existe e nao e minha responde
 * igual a ONG que nao existe. Distinguir as duas entregaria a existencia de um
 * tenant alheio, que e a forma "nao revela" do contrato de isolamento
 * (ADR 0001).
 */
export const setActiveOrganization = mutation({
  args: { organizationId: v.id("organizations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const candidatas = await listEligibleMemberships(ctx, user._id);

    const escolhida = candidatas.some(
      ({ organization }) => organization._id === args.organizationId,
    );
    if (!escolhida) {
      throw forbidden();
    }

    await ctx.db.patch(user._id, { active_organization_id: args.organizationId });
    return null;
  },
});

export const list = orgQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    ativo: v.optional(v.boolean()),
    organizacao: v.optional(v.string()),
  },
  returns: v.object({
    page: v.array(userSummaryValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, membership } = ctx;
    requireAnyPermission(actor, ["users.invite", "users.manage_permissions"]);

    const search = args.search?.trim().toLowerCase();

    // A equipe e a lista de **vinculos** da ONG, nao a lista de contas: a conta
    // e global e pode pertencer a mais de uma organizacao.
    const result = await ctx.db
      .query("memberships")
      .withIndex("by_organization", (q) =>
        q.eq("organization_id", membership.organization_id),
      )
      .order("desc")
      .paginate(normalizePaginationOpts(args.paginationOpts));

    const members = (
      await Promise.all(
        result.page.map((vinculo) => ctx.db.get("users", vinculo.user_id)),
      )
    ).filter((user): user is Doc<"users"> => user !== null);

    // O filtro corre sobre a ficha, e nao sobre a conta: e a ficha que sabe se o
    // vinculo com **esta** ONG vale.
    const fichas = await Promise.all(
      members.map((user) => toUserSummary(ctx, user, membership.organization_id)),
    );

    const page = fichas
      .filter((user) => {
        if (args.ativo !== undefined && user.ativo !== args.ativo) {
          return false;
        }
        if (
          args.organizacao &&
          user.organizacao.toLowerCase() !== args.organizacao.toLowerCase()
        ) {
          return false;
        }
        if (!search) {
          return true;
        }
        return (
          user.nome.toLowerCase().includes(search) ||
          user.email.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const listOrganizations = orgQuery({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const { user: actor, membership } = ctx;
    requireAnyPermission(actor, ["users.invite", "users.manage_permissions"]);

    // O filtro da lista de equipe: as afiliacoes que aparecem nela, e so as
    // dela. Varrer `users` devolveria o texto livre de todas as ONGs da base.
    const members = await listOrganizationUsers(ctx, membership.organization_id);
    return [...new Set(members.map((user) => user.organizacao))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    );
  },
});

export const get = orgQuery({
  args: { userId: v.id("users") },
  returns: userSummaryValidator,
  handler: async (ctx, args) => {
    const { user: actor, membership } = ctx;
    requireAnyPermission(actor, ["users.invite", "users.manage_permissions"]);

    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw notFound("Usuário");
    }

    // A ONG so le a ficha de quem e dela: sem o vinculo, a conta e de outro
    // tenant e nem o nome dela sai daqui.
    const alvo = await getMembership(ctx, args.userId, membership.organization_id);
    if (!alvo) {
      throw notFound("Usuário");
    }

    return await toUserSummary(ctx, user, membership.organization_id);
  },
});

export const getInviteActor = internalQuery({
  args: {},
  returns: inviteActorValidator,
  handler: async (ctx) => {
    const actor = await getCurrentUser(ctx);
    const membership = requireMembership(actor);
    return {
      actorId: actor._id,
      organizationId: membership.organization_id,
      permissions: validatePermissions(actor.permissions),
    };
  },
});

/**
 * Conta ja existente nao bloqueia o convite: e o caminho de uma pessoa entrar
 * numa segunda ONG. So quem **ja esta na equipe** desta ONG — conta ativa e
 * vinculo que ja vale — nao tem convite a receber.
 *
 * Convite em aberto e vinculo desativado nao contam: em nenhum dos dois o
 * vinculo vale, e reconvidar e a unica saida quando o token expira, o e-mail se
 * perde ou a pessoa volta para a equipe.
 */
export const resolveInviteTarget = internalQuery({
  args: { email: v.string(), organizationId: v.id("organizations") },
  returns: v.object({
    contaExistente: v.boolean(),
    jaNaEquipe: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();

    if (!user) {
      return { contaExistente: false, jaNaEquipe: false };
    }

    const membership = await getMembership(ctx, user._id, args.organizationId);
    return {
      contaExistente: true,
      jaNaEquipe: user.ativo && membership !== null && isMembershipEffective(membership),
    };
  },
});

export const createInvite = internalMutation({
  args: {
    ...inviteArgs,
    token: v.string(),
    actorId: v.id("users"),
    organizationId: v.id("organizations"),
  },
  // `false` quando o convite nao foi criado — e entao nenhum e-mail sai.
  returns: v.boolean(),
  handler: async (ctx, args) => {
    if (args.permissionTemplateId) {
      const template = await ctx.db.get(
        "permission_templates",
        args.permissionTemplateId,
      );
      if (
        !template ||
        template.organization_id !== args.organizationId ||
        !template.ativo
      ) {
        // Modelo alheio e modelo inexistente têm a mesma resposta: o convite
        // não pode revelar o catálogo de outra ONG.
        throw notFound("Modelo de permissão");
      }
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();

    const vinculoAtual = existing
      ? await getMembership(ctx, existing._id, args.organizationId)
      : null;
    if (existing?.ativo && vinculoAtual && isMembershipEffective(vinculoAtual)) {
      // So se chega aqui numa corrida: a pessoa entrou na equipe depois de
      // `resolveInviteTarget`. Recusar daria ao coordenador a resposta
      // diferente que o convite nao pode dar; o desfecho e o mesmo do caminho
      // "ja na equipe".
      await recordAudit(ctx, {
        organizationId: args.organizationId,
        actorUserId: args.actorId,
        action: "users.invite_ignored",
        entityType: "user",
        entityId: existing._id,
        summary: `Convite ignorado: ${args.email} já está na equipe`,
      });
      return false;
    }

    const now = Date.now();
    // A conta e global: convidar quem ja tem conta nao cria outra, nem mexe no
    // nome ou na afiliacao dela — so acrescenta o vinculo com esta ONG.
    const userId =
      existing?._id ??
      (await ctx.db.insert("users", {
        nome: args.nome.trim(),
        name: args.nome.trim(),
        email: args.email,
        telefone: args.telefone,
        organizacao: args.organizacao.trim(),
        ativo: false,
        criado_em: now,
        criado_por: args.actorId,
      }));

    // A pendencia do convite mora no vinculo (`aceite: "pendente"`), e so
    // nele: `users.ativo` e da conta e nao diz nada sobre esta ONG — ela segue
    // ativa depois que a pessoa sai da equipe (issue #22). Usa-lo como sinal
    // daria vinculo valendo a quem foi desativado e reconvidado, antes de
    // qualquer aceite dela.
    if (vinculoAtual) {
      // Reconvite: inserir outro vinculo deixaria dois com a mesma ONG — e
      // `getMembership` le por `.unique()`. Renovar este reemite o convite e
      // devolve o aceite a pessoa, que e quem decide entrar. `aceito_em` fica:
      // e a prova de que ela ja escolheu uma senha (`isInviteForExistingAccount`).
      await ctx.db.patch(vinculoAtual._id, {
        permissions: args.permissions,
        ativo: true,
        aceite: "pendente",
        atualizado_em: now,
        atualizado_por: args.actorId,
      });
    } else {
      // A permissao e do vinculo com a ONG que convidou, nunca da conta, e ele
      // nasce pendente: uma ONG nao anexa a conta de alguem sem que a pessoa
      // concorde.
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: args.organizationId,
        permissions: args.permissions,
        aceite: "pendente",
        criado_por: args.actorId,
      });
    }

    // O reconvite substitui o link anterior, nao se soma a ele (#88): o velho,
    // encaminhado ou vazado, continuaria concluindo aceite — e, aceito depois
    // de a pessoa sair da equipe, religaria um vinculo que a ONG desligou.
    // Gasto aqui, ele responde como link ja usado.
    for await (const anterior of ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q.eq("organization_id", args.organizationId).eq("email", args.email),
      )) {
      if (anterior.used_at === undefined) {
        await ctx.db.patch(anterior._id, { used_at: now });
      }
    }

    await ctx.db.insert("user_invites", {
      organization_id: args.organizationId,
      user_id: userId,
      email: args.email,
      conta_existente: await hasPasswordCredential(ctx, args.email),
      nome: args.nome,
      organizacao: args.organizacao,
      telefone: args.telefone,
      token_hash: await hashToken(args.token),
      expires_at: now + INVITE_TTL_MS,
      criado_em: now,
      criado_por: args.actorId,
    });

    await recordAudit(ctx, {
      organizationId: args.organizationId,
      actorUserId: args.actorId,
      action: "users.invite",
      entityType: "user",
      entityId: userId,
      summary: `Convite enviado para ${args.email}`,
      metadata: { nome: args.nome, organizacao: args.organizacao },
    });

    return true;
  },
});

export const invite = action({
  args: inviteArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await ctx.runQuery(internal.users.getInviteActor, {});
    if (!hasPermission(actor.permissions, "users.invite")) {
      throw forbidden();
    }

    const email = normalizeEmail(args.email);
    if (!isValidEmail(email)) {
      throw validationError("Email inválido.");
    }

    // Antes da bifurcacao: sem e-mail configurado, os dois caminhos tem que
    // falhar igual. So o do e-mail novo chegaria ao envio, e o de quem ja esta
    // na equipe voltaria "sucesso" — diferenca que diria de quem e o e-mail.
    requireEmailConfig();

    const target = await ctx.runQuery(internal.users.resolveInviteTarget, {
      email,
      organizationId: actor.organizationId,
    });
    if (target.jaNaEquipe) {
      // A resposta ao coordenador e a mesma exista conta ou nao naquele e-mail.
      // Recusar aqui transformaria o formulario de convite em sondagem: quem
      // quisesse saber se alguem usa a plataforma bastaria convida-lo e ler o
      // erro. O rastro da tentativa fica na trilha da propria ONG, que so quem
      // ja esta dentro dela le.
      await ctx.runMutation(internal.audit.recordAuditInternal, {
        organizationId: actor.organizationId,
        actorUserId: actor.actorId,
        action: "users.invite_ignored",
        entityType: "user",
        summary: `Convite ignorado: ${email} já está na equipe`,
      });
      return null;
    }

    const permissions = validatePermissions(args.permissions);
    const nome = args.nome.trim();
    const organizacao = args.organizacao.trim();
    const rawToken = generateRawToken();

    const criado = await ctx.runMutation(internal.users.createInvite, {
      nome,
      email,
      organizacao,
      telefone: args.telefone,
      permissionTemplateId: args.permissionTemplateId,
      permissions,
      token: rawToken,
      actorId: actor.actorId,
      organizationId: actor.organizationId,
    });

    // O e-mail sai depois do convite existir, e so se ele existir: um token
    // enviado antes poderia nao ter convite nenhum por tras. Se o envio falhar
    // aqui, o convite fica pendente e reconvidar reemite o link.
    if (criado) {
      await ctx.runAction(internal.emails.sendInviteEmail, {
        email,
        nome,
        token: rawToken,
      });
    }

    return null;
  },
});

export const updatePermissions = orgMutation({
  args: {
    userId: v.id("users"),
    permissions: v.array(permissionValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId, membership: actorMembership } = ctx;
    requirePermission(actor, "users.manage_permissions");

    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw notFound("Usuário");
    }

    // Concessao e sempre local: a ONG mexe no vinculo dela, e so nele.
    const membership = await getMembership(
      ctx,
      args.userId,
      actorMembership.organization_id,
    );
    if (!membership) {
      throw notFound("Usuário");
    }

    const permissions = validatePermissions(args.permissions);

    if (
      user.ativo &&
      hasTeamAccess(membership.permissions) &&
      !hasTeamAccess(permissions)
    ) {
      const managers = await countActiveTeamManagers(
        ctx,
        actorMembership.organization_id,
      );
      if (managers <= 1) {
        throw conflict(
          "Não e possível remover a ultima conta ativa com acesso a Equipe.",
        );
      }
    }

    await setMembershipPermissions(ctx, membership._id, permissions, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "users.update_permissions",
      entityType: "user",
      entityId: args.userId,
      summary: `Permissoes atualizadas para ${user.email ?? user.nome}`,
      metadata: { permissions },
    });

    return null;
  },
});

export const setVeterinario = orgMutation({
  args: {
    userId: v.id("users"),
    veterinario: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "users.manage_permissions");

    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw notFound("Usuário");
    }

    // A ONG so mexe em quem e dela: sem o vinculo, a conta e de outro tenant.
    // E o vinculo tem que valer (#88): a marcacao e da conta global e aparece
    // em todas as ONGs dela, e quem ainda nao aceitou o convite — ou ja saiu
    // da equipe — nao e desta ONG para ela grava-la. A ficha pendente ja
    // esconde a marcacao; a escrita segue o mesmo criterio da leitura.
    const membership = await getMembership(ctx, args.userId, organizationId);
    if (!membership || !isMembershipEffective(membership)) {
      throw notFound("Usuário");
    }

    await ctx.db.patch(args.userId, {
      veterinario: args.veterinario,
      atualizado_em: Date.now(),
      atualizado_por: actor._id,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "users.set_veterinario",
      entityType: "user",
      entityId: args.userId,
      summary: `Marcação de veterinário ${args.veterinario ? "ativada" : "removida"} para ${user.email ?? user.nome}`,
    });

    return null;
  },
});

/**
 * Preferencias da pessoa **nesta** ONG (issue #25).
 *
 * O patch e no vinculo, nao na conta: `ctx.membership` e o vinculo com a ONG
 * ativa da sessao, entao desligar o alerta aqui nao toca no vinculo com
 * nenhuma outra organizacao. O que for atributo da conta (nome, telefone,
 * veterinario) segue em outras mutations, porque muda para todas as ONGs de
 * uma vez.
 */
export const updateMyPreferences = orgMutation({
  args: {
    receber_alertas_resgate: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = ctx.user;

    await ctx.db.patch(ctx.membership._id, {
      receber_alertas_resgate: args.receber_alertas_resgate,
      atualizado_em: Date.now(),
      atualizado_por: actor._id,
    });

    return null;
  },
});

export const deactivate = orgMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId, membership: actorMembership } = ctx;
    requirePermission(actor, "users.deactivate");

    if (args.userId === actor._id) {
      throw forbidden("Você não pode desativar a propria conta.");
    }

    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw notFound("Usuário");
    }

    // So se desativa quem esta na equipe: sem vinculo efetivo com esta ONG nao
    // ha o que desativar aqui, e a guarda do ultimo gerente abaixo passaria
    // trivialmente.
    const membership = await getMembership(
      ctx,
      args.userId,
      actorMembership.organization_id,
    );
    if (!membership || !isMembershipEffective(membership)) {
      throw notFound("Usuário");
    }

    const permissions = await resolveMembershipPermissions(
      ctx,
      args.userId,
      actorMembership.organization_id,
    );

    if (user.ativo && hasTeamAccess(permissions)) {
      const managers = await countActiveTeamManagers(
        ctx,
        actorMembership.organization_id,
      );
      if (managers <= 1) {
        throw conflict(
          "Não e possível desativar a ultima conta ativa com acesso a Equipe.",
        );
      }
    }

    // Quem sai e o **vinculo**, e so ele (issue #22): a conta e global, e
    // nenhuma ONG a desativa — nem quando este era o ultimo vinculo dela. Isso
    // e do administrador da plataforma. Sem vinculo efetivo, a conta entra e
    // fica sem ONG ativa, estado que a sessao ja sabe mostrar.
    await ctx.db.patch(membership._id, {
      ativo: false,
      atualizado_em: Date.now(),
      atualizado_por: actor._id,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "users.deactivate",
      entityType: "user",
      entityId: args.userId,
      summary: `Usuário desativado: ${user.email ?? user.nome}`,
    });

    return null;
  },
});

export const getInvitePreview = query({
  args: { token: v.string() },
  returns: v.union(
    v.object({
      status: v.literal("valid"),
      nome: v.string(),
      email: v.string(),
      organizacao: v.string(),
      conta_existente: v.boolean(),
    }),
    v.object({ status: v.literal("expired") }),
    v.object({ status: v.literal("used") }),
    v.object({ status: v.literal("invalid") }),
  ),
  handler: async (ctx, args) => {
    const tokenHash = await hashToken(args.token);
    const invite = await ctx.db
      .query("user_invites")
      .withIndex("by_token_hash", (q) => q.eq("token_hash", tokenHash))
      .unique();

    if (!invite) {
      return { status: "invalid" as const };
    }
    if (invite.used_at) {
      return { status: "used" as const };
    }
    if (invite.expires_at < Date.now()) {
      return { status: "expired" as const };
    }

    const user = await ctx.db.get("users", invite.user_id);
    const membership = user
      ? await getMembership(ctx, user._id, invite.organization_id)
      : null;
    if (!user || !membership?.ativo) {
      return { status: "invalid" as const };
    }

    return {
      status: "valid" as const,
      nome: user.nome,
      email: user.email ?? invite.email,
      organizacao: user.organizacao,
      conta_existente: await isInviteForExistingAccount(ctx, invite, user),
    };
  },
});

/**
 * O convite em aberto daquele token, ou a recusa. Serve as duas pontas do
 * aceite: a validacao do comeco e a conclusao do fim.
 *
 * Em aberto e tambem ter um vinculo ligado por tras: a ONG que o desligou
 * desligou o convite junto, e aceita-lo ligaria a conta sem vinculo que valha.
 * A recusa vem ja na validacao, antes de a credencial ser criada — o Convex
 * Auth liga a conta ao cria-la.
 */
async function requireOpenInvite(
  ctx: QueryCtx,
  token: string,
): Promise<{
  invite: Doc<"user_invites">;
  user: Doc<"users">;
  membership: Doc<"memberships">;
}> {
  const tokenHash = await hashToken(token);
  const invite = await ctx.db
    .query("user_invites")
    .withIndex("by_token_hash", (q) => q.eq("token_hash", tokenHash))
    .unique();

  if (!invite) {
    throw validationError("Convite inválido.");
  }
  if (invite.used_at) {
    throw tokenUsed();
  }
  if (invite.expires_at < Date.now()) {
    throw tokenExpired();
  }

  const user = await ctx.db.get("users", invite.user_id);
  if (!user) {
    throw notFound("Usuário");
  }
  const membership = await getMembership(ctx, user._id, invite.organization_id);
  if (!membership?.ativo) {
    throw validationError("Convite inválido.");
  }
  return { invite, user, membership };
}

/**
 * Valida o aceite sem gastar o token. A senha e recusada aqui, antes de
 * qualquer efeito: uma senha curta nao pode deixar a pessoa com o unico link
 * dela gasto por um erro de digitacao.
 */
export const validateInviteToken = internalQuery({
  args: { token: v.string(), password: v.optional(v.string()) },
  returns: v.object({
    contaExistente: v.boolean(),
    temCredencial: v.boolean(),
    email: v.string(),
    nome: v.string(),
    organizacao: v.string(),
  }),
  handler: async (ctx, args) => {
    const { invite, user } = await requireOpenInvite(ctx, args.token);

    // Conta que ja existe entra com a senha que ja tem; a que nasce aqui
    // precisa de uma, e quem a escolhe e a propria pessoa.
    const contaExistente = await isInviteForExistingAccount(ctx, invite, user);
    if (!contaExistente && (args.password ?? "").length < 8) {
      throw validationError("Senha deve ter pelo menos 8 caracteres.");
    }

    const email = user.email ?? invite.email;
    return {
      contaExistente,
      temCredencial: await hasPasswordCredential(ctx, email),
      email,
      nome: user.nome,
      organizacao: user.organizacao,
    };
  },
});

/**
 * O fim do aceite, numa transacao so: o vinculo passa a valer e o token e
 * gasto — juntos ou nenhum. E aqui que `aceite` deixa de ser `"pendente"`; ate
 * entao a pessoa nao ve nada da ONG que convidou.
 *
 * `users.ativo` nao entra nessa garantia. A conta nascida do convite e ligada
 * aqui tambem, mas o `createAccount` do Convex Auth ja a liga antes, fora
 * desta transacao (callback `createOrUpdateUser`, convex/auth.ts) — uma
 * tentativa que falha depois da credencial deixa a conta ativa com o vinculo
 * ainda pendente. Isso nao da acesso a ONG nenhuma (o vinculo nao vale), e a
 * retentativa com o mesmo link conclui o aceite.
 *
 * O token e conferido de novo porque dois aceites podem correr juntos: o
 * segundo a chegar aqui encontra o `used_at` do primeiro e e recusado.
 */
export const completeInviteAcceptance = internalMutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { invite, user, membership } = await requireOpenInvite(ctx, args.token);

    const now = Date.now();
    // A conta criada pelo convite nasce inativa, e aceitar e o que a liga — e
    // so ela: e a que o aceite nao trata como existente
    // (`isInviteForExistingAccount`). Conta que ja existia fica como esta, porque
    // `users.ativo` e decisao do administrador da plataforma, nunca de uma ONG
    // (issue #22). Desativada por ele, a conta aceita o vinculo, que passa a
    // valer, e continua sem entrar ate a plataforma reativa-la.
    const nasceuDoConvite = !(await isInviteForExistingAccount(ctx, invite, user));
    await ctx.db.patch(user._id, {
      ...(nasceuDoConvite ? { ativo: true } : {}),
      ultimo_acesso_em: now,
      atualizado_em: now,
    });
    if (membership.aceite !== "aceito") {
      await ctx.db.patch(membership._id, { aceite: "aceito", aceito_em: now });
    }
    await ctx.db.patch(invite._id, { used_at: now });

    // A ONG do log e a **do convite**, nao a ONG ativa da conta: quem aceita um
    // convite da ONG B pode ter a ONG A escolhida no seletor, e o registro
    // cairia onde o evento nao aconteceu.
    await recordAudit(ctx, {
      organizationId: invite.organization_id,
      actorUserId: user._id,
      action: "users.accept_invite",
      entityType: "user",
      entityId: user._id,
      summary: `Convite aceito por ${user.email ?? invite.email}`,
    });

    return null;
  },
});

/**
 * Valida no comeco, gasta o token no fim. A credencial e a unica etapa fora da
 * transacao final — o Convex Auth roda na propria —, entao ela precisa poder
 * ser refeita: se uma tentativa anterior criou a conta e falhou depois, a
 * seguinte encontra a credencial e so troca a senha pela que a pessoa acabou
 * de digitar.
 */
export const acceptInvite = action({
  args: {
    token: v.string(),
    // Ausente quando a conta ja existe: a pessoa entra com a senha que ja tem.
    password: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const invite = await ctx.runQuery(internal.users.validateInviteToken, {
      token: args.token,
      password: args.password,
    });

    if (!invite.contaExistente) {
      // `validateInviteToken` ja recusou a senha curta.
      const account = { id: invite.email, secret: args.password ?? "" };

      if (invite.temCredencial) {
        await modifyAccountCredentials(ctx, { provider: "password", account });
      } else {
        await createAccount(ctx, {
          provider: "password",
          account,
          profile: {
            email: invite.email,
            name: invite.nome,
            nome: invite.nome,
            organizacao: invite.organizacao,
            ativo: true,
            criado_em: Date.now(),
          },
        });
      }
    }

    await ctx.runMutation(internal.users.completeInviteAcceptance, {
      token: args.token,
    });

    return null;
  },
});

export const requestPasswordReset = mutation({
  args: { email: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    if (!isValidEmail(email)) {
      throw validationError("Email inválido.");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .unique();

    if (!user?.ativo) {
      return null;
    }

    const now = Date.now();
    const rawToken = generateRawToken();
    await ctx.db.insert("password_reset_tokens", {
      user_id: user._id,
      email,
      token_hash: await hashToken(rawToken),
      expires_at: now + RESET_TTL_MS,
      criado_em: now,
    });

    await ctx.scheduler.runAfter(0, internal.emails.sendPasswordResetEmail, {
      email,
      token: rawToken,
    });

    return null;
  },
});

export const consumePasswordResetToken = internalMutation({
  args: { token: v.string() },
  returns: v.object({
    userId: v.id("users"),
    email: v.string(),
  }),
  handler: async (ctx, args) => {
    const tokenHash = await hashToken(args.token);
    const reset = await ctx.db
      .query("password_reset_tokens")
      .withIndex("by_token_hash", (q) => q.eq("token_hash", tokenHash))
      .unique();

    if (!reset) {
      throw validationError("Link de reset inválido.");
    }
    if (reset.used_at) {
      throw tokenUsed();
    }
    if (reset.expires_at < Date.now()) {
      throw tokenExpired();
    }

    await ctx.db.patch(reset._id, { used_at: Date.now() });

    return {
      userId: reset.user_id,
      email: reset.email,
    };
  },
});

export const resetPasswordWithToken = action({
  args: {
    token: v.string(),
    password: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.password.length < 8) {
      throw validationError("Senha deve ter pelo menos 8 caracteres.");
    }

    const reset = await ctx.runMutation(internal.users.consumePasswordResetToken, {
      token: args.token,
    });

    await retrieveAccount(ctx, {
      provider: "password",
      account: { id: reset.email },
    });

    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: {
        id: reset.email,
        secret: args.password,
      },
    });

    await invalidateSessions(ctx, { userId: reset.userId });

    // Sem registro na trilha de auditoria (ADR 0002, issue #76): a redefinicao
    // e evento da **conta**, que e global e nao pertence a ONG nenhuma. A trilha
    // da ONG so guarda acoes praticadas dentro dela, e escolher uma ONG aqui
    // seria escolher pelo seletor — um destino que a propria pessoa dirige.
    return null;
  },
});

export const getResetPreview = query({
  args: { token: v.string() },
  returns: v.union(
    v.object({ status: v.literal("valid") }),
    v.object({ status: v.literal("expired") }),
    v.object({ status: v.literal("used") }),
    v.object({ status: v.literal("invalid") }),
  ),
  handler: async (ctx, args) => {
    const tokenHash = await hashToken(args.token);
    const reset = await ctx.db
      .query("password_reset_tokens")
      .withIndex("by_token_hash", (q) => q.eq("token_hash", tokenHash))
      .unique();

    if (!reset) {
      return { status: "invalid" as const };
    }
    if (reset.used_at) {
      return { status: "used" as const };
    }
    if (reset.expires_at < Date.now()) {
      return { status: "expired" as const };
    }
    return { status: "valid" as const };
  },
});

/** Contas por lote na migracao abaixo — cabe folgado nos limites de uma mutation. */
const LEGACY_REACTIVATION_BATCH = 100;

/**
 * Migracao unica (issue #22): religa as contas que a regra antiga derrubou.
 *
 * Ate a #22, `deactivate` gravava `users.ativo = false` quando a pessoa saia do
 * ultimo vinculo, e aceitar um convite era o que a religava. Hoje so a
 * plataforma desativa conta, e o aceite nao religa conta que ja existia
 * (`completeInviteAcceptance`). Sem esta migracao, quem caiu pela regra antiga
 * e foi reconvidado aceita o vinculo, continua sem entrar e aparece como
 * "Vinculo inativo" mesmo com vinculo efetivo.
 *
 * O criterio e conta inativa **que ja tem senha**. O cascade desativava o
 * vinculo antes de derrubar a conta, entao a conta legada costuma estar com o
 * vinculo tambem inativo — filtrar por vinculo efetivo a deixaria de fora. E a
 * senha basta para separa-la: o cadastro aberto e recusado, a conta nascida do
 * convite so ganha senha no aceite, que ja a cria ativa, e a plataforma ainda
 * nao desativa conta. Conta inativa sem senha e convite em aberto e fica como
 * esta. Idempotente: rodar de novo nao encontra mais ninguem a religar —
 * enquanto a plataforma nao desativar contas; depois disso, rodar de novo
 * religaria as que ela desligou.
 *
 * Percorre `by_active` em lotes e agenda o proximo ate o fim. Rodar uma vez
 * por deployment, depois do deploy desta versao:
 *
 *     npx convex run users:reactivateLegacyDeactivatedAccounts '{}'
 *
 * (com `--prod` para producao). O retorno e so do primeiro lote; os demais
 * rodam agendados.
 */
export const reactivateLegacyDeactivatedAccounts = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.object({ reativadas: v.number(), isDone: v.boolean() }),
  handler: async (ctx, args) => {
    const lote = await ctx.db
      .query("users")
      .withIndex("by_active", (q) => q.eq("ativo", false))
      .paginate({ numItems: LEGACY_REACTIVATION_BATCH, cursor: args.cursor ?? null });

    const now = Date.now();
    let reativadas = 0;
    for (const user of lote.page) {
      if (!user.email || !(await hasPasswordCredential(ctx, user.email))) {
        continue;
      }
      await ctx.db.patch(user._id, { ativo: true, atualizado_em: now });
      reativadas += 1;
    }

    if (!lote.isDone) {
      await ctx.scheduler.runAfter(0, internal.users.reactivateLegacyDeactivatedAccounts, {
        cursor: lote.continueCursor,
      });
    }

    return { reativadas, isDone: lote.isDone };
  },
});
