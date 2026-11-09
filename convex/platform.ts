import { v } from "convex/values";

// Console da plataforma (ADR 0001): administradores da plataforma nao possuem
// vinculo com nenhuma ONG e operam fora do isolamento de tenant.
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
// eslint-disable-next-line no-restricted-imports -- console da plataforma e funções internas do fluxo de convite
import { action, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { recordAudit } from "./audit";
import { Organization } from "./domain/entities/Organization";
import { organizationDataValidator } from "./domain/validation/organizationDataValidator";
import { isValidEmail, organizationStatusValidator } from "./domainValidators";
import { conflict, notFound, validationError } from "./errors";
import { hasTeamAccess, requirePlatformAdmin } from "./lib/auth";
import { insertMembership, isMembershipEffective } from "./lib/memberships";
import { insertOrganization, patchOrganization } from "./lib/organizations";
import { generateRawToken, hashToken, INVITE_TTL_MS } from "./lib/tokens";
import { moduleMapToPermissions, SEED_PERMISSION_TEMPLATES } from "./permissions";
import { provisionNewOrganization } from "./seeds";

export const platformCoordinatorStatusValidator = v.object({
  status: v.union(
    v.literal("ativo"),
    v.literal("pendente"),
    v.literal("expirado"),
    v.literal("nenhum"),
  ),
  nome: v.optional(v.string()),
  email: v.optional(v.string()),
  convidado_em: v.optional(v.number()),
  expires_at: v.optional(v.number()),
});

const platformOrganizationValidator = v.object({
  _id: v.id("organizations"),
  _creationTime: v.number(),
  nome: v.string(),
  slug: v.string(),
  cidade: v.string(),
  cnpj: v.optional(v.string()),
  email: v.optional(v.string()),
  telefone: v.optional(v.string()),
  situacao: organizationStatusValidator,
  criado_em: v.number(),
  coordenador: v.optional(platformCoordinatorStatusValidator),
});

/**
 * Inspeciona a situacao do coordenador da ONG para o console da plataforma (RF38).
 */
export async function getOrganizationCoordinator(
  ctx: QueryCtx | MutationCtx,
  organizationId: Id<"organizations">,
) {
  // 1. Procurar membro ativo com permissão de coordenador/gestão de equipe
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_organization_and_active", (q) =>
      q.eq("organization_id", organizationId).eq("ativo", true),
    )
    .collect();

  for (const membership of memberships) {
    if (isMembershipEffective(membership) && hasTeamAccess(membership.permissions)) {
      const user = await ctx.db.get("users", membership.user_id);
      if (user?.ativo) {
        return {
          status: "ativo" as const,
          nome: user.nome,
          email: user.email ?? "",
        };
      }
    }
  }

  // 2. Procurar convite mais recente pendente
  const invites = await ctx.db
    .query("user_invites")
    .withIndex("by_organization_and_email", (q) =>
      q.eq("organization_id", organizationId),
    )
    .order("desc")
    .collect();

  const pendingInvite = invites.find((inv) => !inv.used_at);
  if (pendingInvite) {
    const user = await ctx.db.get("users", pendingInvite.user_id);
    const isExpired = pendingInvite.expires_at < Date.now();
    return {
      status: isExpired ? ("expirado" as const) : ("pendente" as const),
      nome: user?.nome,
      email: pendingInvite.email,
      convidado_em: pendingInvite.criado_em,
      expires_at: pendingInvite.expires_at,
    };
  }

  return {
    status: "nenhum" as const,
  };
}

/**
 * Listagem de todas as organizacoes cadastradas para o console da plataforma.
 * Exclusivo para platform_admin (ADR 0001 / D03).
 */
export const listOrganizations = query({
  args: {},
  returns: v.array(platformOrganizationValidator),
  handler: async (ctx) => {
    await requirePlatformAdmin(ctx);

    const orgs = await ctx.db.query("organizations").collect();
    const sorted = orgs.sort((a, b) => b.criado_em - a.criado_em);

    return await Promise.all(
      sorted.map(async (org) => {
        const coordenador = await getOrganizationCoordinator(ctx, org._id);
        return {
          _id: org._id,
          _creationTime: org._creationTime,
          nome: org.nome,
          slug: org.slug,
          cidade: org.cidade,
          cnpj: org.cnpj,
          email: org.email,
          telefone: org.telefone,
          situacao: org.situacao,
          criado_em: org.criado_em,
          coordenador,
        };
      }),
    );
  },
});

/**
 * Cadastro de uma nova organizacao no console da plataforma.
 * Exclusivo para platform_admin (ADR 0001 / D03).
 * O slug e unico e imutavel. O CNPJ (quando informado) tambem e unico.
 */
export const createOrganization = mutation({
  args: {
    nome: v.string(),
    cidade: v.string(),
    slug: v.string(),
    cnpj: v.optional(v.string()),
    email: v.optional(v.string()),
    telefone: v.optional(v.string()),
  },
  returns: v.object({
    organizationId: v.id("organizations"),
    slug: v.string(),
  }),
  handler: async (ctx, args) => {
    const actor = await requirePlatformAdmin(ctx);

    const nome = args.nome.trim();
    if (nome.length < 2) {
      throw validationError("Nome da organização deve ter no mínimo 2 caracteres.");
    }

    const cidade = args.cidade.trim();
    if (!cidade) {
      throw validationError("Cidade é obrigatória.");
    }

    if (args.email && args.email.trim() !== "") {
      const email = args.email.trim().toLowerCase();
      if (!isValidEmail(email)) {
        throw validationError("Email de contato inválido.");
      }
    }

    const organizationId = await insertOrganization(ctx, {
      nome,
      cidade,
      slug: args.slug,
      cnpj: args.cnpj,
      email: args.email?.trim() || undefined,
      telefone: args.telefone?.trim() || undefined,
      criado_por: actor._id,
    });

    // Provisionamento automático de catálogos padrão (RF37 / Issue #27)
    await provisionNewOrganization(ctx, organizationId);

    const created = await ctx.db.get("organizations", organizationId);
    if (!created) {
      throw validationError("Falha ao cadastrar organização.");
    }

    return {
      organizationId,
      slug: created.slug,
    };
  },
});

/**
 * Suspende uma ONG ativa. A ONG continua existindo com todos os dados
 * preservados, mas nenhum membro consegue abrir sessao de trabalho enquanto
 * durar a suspensao (issue #29).
 * Exclusivo para platform_admin (ADR 0001 / D03).
 */
export const suspendOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePlatformAdmin(ctx);

    const org = await ctx.db.get("organizations", args.organizationId);
    if (!org) {
      throw notFound("Organização");
    }
    if (org.situacao === "suspensa") {
      throw validationError("A organização já está suspensa.");
    }

    await patchOrganization(ctx, args.organizationId, { situacao: "suspensa" });
    return null;
  },
});

export const getPlatformAdminActor = internalQuery({
  args: {},
  returns: v.object({
    actorId: v.id("users"),
    email: v.optional(v.string()),
  }),
  handler: async (ctx) => {
    const actor = await requirePlatformAdmin(ctx);
    return {
      actorId: actor._id,
      email: actor.email,
    };
  },
});

export const createCoordinatorInviteRecord = internalMutation({
  args: {
    organizationId: v.id("organizations"),
    actorId: v.id("users"),
    nome: v.string(),
    email: v.string(),
    telefone: v.optional(v.string()),
    rawToken: v.string(),
  },
  returns: v.object({
    rawToken: v.string(),
    email: v.string(),
    nome: v.string(),
  }),
  handler: async (ctx, args) => {
    const org = await ctx.db.get("organizations", args.organizationId);
    if (!org) {
      throw notFound("Organização");
    }
    const coordStatus = await getOrganizationCoordinator(ctx, args.organizationId);
    if (coordStatus.status === "ativo") {
      throw conflict("A organização já possui um coordenador ativo.");
    }

    const email = args.email.trim().toLowerCase();
    const nome = args.nome.trim();
    const now = Date.now();
    const tokenHash = await hashToken(args.rawToken);
    const permissions = moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap);

    const existingUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .unique();

    let userId: Id<"users">;
    if (existingUser) {
      userId = existingUser._id;
    } else {
      userId = await ctx.db.insert("users", {
        nome,
        name: nome,
        email,
        telefone: args.telefone?.trim() || undefined,
        organizacao: org.nome,
        ativo: false,
        criado_em: now,
        criado_por: args.actorId,
      });
    }

    const existingMembership = await ctx.db
      .query("memberships")
      .withIndex("by_user_and_organization", (q) =>
        q.eq("user_id", userId).eq("organization_id", args.organizationId),
      )
      .unique();

    if (existingMembership) {
      await ctx.db.patch(existingMembership._id, {
        permissions,
        ativo: true,
        aceite: "pendente",
        aceito_em: undefined,
        atualizado_em: now,
        atualizado_por: args.actorId,
      });
    } else {
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: args.organizationId,
        permissions,
        aceite: "pendente",
        criado_por: args.actorId,
      });
    }

    await ctx.db.insert("user_invites", {
      organization_id: args.organizationId,
      user_id: userId,
      email,
      conta_existente: existingUser !== null,
      token_hash: tokenHash,
      expires_at: now + INVITE_TTL_MS,
      criado_em: now,
      criado_por: args.actorId,
    });

    await recordAudit(ctx, {
      organizationId: args.organizationId,
      actorUserId: args.actorId,
      action: "platform.invite_coordinator",
      entityType: "user",
      entityId: userId,
      summary: `Primeiro coordenador convidado: ${email}`,
      metadata: { nome, email, organizacao: org.nome },
    });

    return {
      rawToken: args.rawToken,
      email,
      nome,
    };
  },
});

export const prepareResendCoordinatorInvite = internalMutation({
  args: {
    organizationId: v.id("organizations"),
    actorId: v.id("users"),
    rawToken: v.string(),
  },
  returns: v.object({
    rawToken: v.string(),
    email: v.string(),
    nome: v.string(),
  }),
  handler: async (ctx, args) => {
    const org = await ctx.db.get("organizations", args.organizationId);
    if (!org) {
      throw notFound("Organização");
    }

    const coordStatus = await getOrganizationCoordinator(ctx, args.organizationId);
    if (coordStatus.status === "ativo") {
      throw conflict("A organização já possui um coordenador ativo.");
    }

    const invites = await ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q.eq("organization_id", args.organizationId),
      )
      .order("desc")
      .collect();

    const pendingInvite = invites.find((inv) => !inv.used_at);
    if (!pendingInvite) {
      throw notFound("Nenhum convite pendente encontrado para esta organização.");
    }

    const user = await ctx.db.get("users", pendingInvite.user_id);
    if (!user) {
      throw notFound("Usuário");
    }

    const now = Date.now();
    const tokenHash = await hashToken(args.rawToken);

    await ctx.db.patch(pendingInvite._id, {
      token_hash: tokenHash,
      expires_at: now + INVITE_TTL_MS,
      criado_em: now,
      criado_por: args.actorId,
    });

    await recordAudit(ctx, {
      organizationId: args.organizationId,
      actorUserId: args.actorId,
      action: "platform.resend_coordinator_invite",
      entityType: "user",
      entityId: pendingInvite.user_id,
      summary: `Convite de coordenador reenviado para ${pendingInvite.email}`,
      metadata: { email: pendingInvite.email, organizacao: org.nome },
    });

    return {
      rawToken: args.rawToken,
      email: pendingInvite.email,
      nome: user.nome,
    };
  },
});

/**
 * Convida o primeiro coordenador da ONG com perfil completo de administrador (RF38 / D03 / UC09).
 * Exclusivo para platform_admin.
 */
export const inviteFirstCoordinator = action({
  args: {
    organizationId: v.id("organizations"),
    nome: v.string(),
    email: v.string(),
    telefone: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await ctx.runQuery(internal.platform.getPlatformAdminActor, {});

    const nome = args.nome.trim();
    if (nome.length < 2) {
      throw validationError("Nome do coordenador deve ter pelo menos 2 caracteres.");
    }

    const email = args.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      throw validationError("Email inválido.");
    }

    const rawToken = generateRawToken();

    const inviteData = await ctx.runMutation(
      internal.platform.createCoordinatorInviteRecord,
      {
        organizationId: args.organizationId,
        actorId: actor.actorId,
        nome,
        email,
        telefone: args.telefone,
        rawToken,
      },
    );

    try {
      await ctx.runAction(internal.emails.sendInviteEmail, {
        email: inviteData.email,
        nome: inviteData.nome,
        token: inviteData.rawToken,
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "";
      const notConfigured = message.includes("Envio de e-mail não configurado");
      throw validationError(
        notConfigured
          ? message
          : "Convite registrado no sistema, mas houve falha no envio do e-mail. Utilize a opção 'Reenviar Convite' para tentar novamente.",
      );
    }

    return null;
  },
});

/**
 * Reenvia o convite do coordenador da ONG (RF38 / UC09).
 * Exclusivo para platform_admin.
 */
export const resendFirstCoordinatorInvite = action({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await ctx.runQuery(internal.platform.getPlatformAdminActor, {});

    const rawToken = generateRawToken();

    const resendData = await ctx.runMutation(
      internal.platform.prepareResendCoordinatorInvite,
      {
        organizationId: args.organizationId,
        actorId: actor.actorId,
        rawToken,
      },
    );

    try {
      await ctx.runAction(internal.emails.sendInviteEmail, {
        email: resendData.email,
        nome: resendData.nome,
        token: resendData.rawToken,
      });
    } catch {
      throw validationError(
        "Falha ao enviar e-mail de convite. Tente novamente mais tarde.",
      );
    }

    return null;
  },
});

/**
 * Reativa uma ONG suspensa, permitindo que os membros voltem a operar
 * normalmente (issue #29).
 * Exclusivo para platform_admin (ADR 0001 / D03).
 */
export const reactivateOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePlatformAdmin(ctx);

    const org = await ctx.db.get("organizations", args.organizationId);
    if (!org) {
      throw notFound("Organização");
    }
    if (org.situacao === "ativa") {
      throw validationError("A organização já está ativa.");
    }

    await patchOrganization(ctx, args.organizationId, { situacao: "ativa" });
    return null;
  },
});
