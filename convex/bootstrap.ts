import { createAccount } from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
// Builder interno (ADR 0001, issue #72): o bootstrap de desenvolvimento cria a
// primeira ONG e o primeiro admin — roda antes de existir qualquer vínculo.
/* eslint-disable no-restricted-imports -- ver comentário acima */
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "./_generated/server";
/* eslint-enable no-restricted-imports */
import {
  getMembership,
  insertMembership,
  setMembershipPermissions,
} from "./lib/memberships";
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import { moduleMapToPermissions, SEED_PERMISSION_TEMPLATES } from "./permissions";

const DEFAULT_ADMIN_EMAIL = "admin@ong.local";
const DEFAULT_PLATFORM_ADMIN_EMAIL = "platform-admin@sistema.local";

const BOOTSTRAP_ORGANIZATION = {
  nome: "ONG OOPA",
  cidade: "Bagé",
  slug: "oopa",
};

async function ensureBootstrapOrganization(
  ctx: MutationCtx,
): Promise<Id<"organizations">> {
  const existing = await findOrganizationBySlug(ctx, BOOTSTRAP_ORGANIZATION.slug);
  return existing?._id ?? (await insertOrganization(ctx, BOOTSTRAP_ORGANIZATION));
}

/**
 * O admin de desenvolvimento so pode alguma coisa pelo vinculo: e nele que a
 * permissao mora.
 */
async function ensureBootstrapMembership(
  ctx: MutationCtx,
  userId: Id<"users">,
): Promise<string[]> {
  const organizationId = await ensureBootstrapOrganization(ctx);
  const permissions = moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap);
  const membership = await getMembership(ctx, userId, organizationId);

  if (membership) {
    await setMembershipPermissions(ctx, membership._id, permissions);
  } else {
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions,
    });
  }

  return permissions;
}

export const getUserByEmail = internalQuery({
  args: { email: v.string() },
  returns: v.union(v.id("users"), v.null()),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();
    return user?._id ?? null;
  },
});

export const inspectUser = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();
    if (!user) return null;
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", user._id))
      .collect();
    return {
      _id: user._id,
      email: user.email,
      platform_admin: user.platform_admin,
      organizacao: user.organizacao,
      memberships,
    };
  },
});

export const resetDevAdminToOrgOnly = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();
    if (!user) throw new Error("Usuário não encontrado");
    await ctx.db.patch(user._id, {
      platform_admin: false,
      ativo: true,
      atualizado_em: Date.now(),
    });
    return { success: true, email: args.email, platform_admin: false };
  },
});

/**
 * Realinha o admin de desenvolvimento com o template "Administrador ONG"
 * atual. Sem isso, um admin criado antes de um modulo novo fica sem as
 * permissoes desse modulo e as telas novas aparecem como "Permissao negada".
 */
export const syncBootstrapPermissions = internalMutation({
  args: { userId: v.id("users") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      ativo: true,
      platform_admin: false,
      atualizado_em: Date.now(),
    });
    return await ensureBootstrapMembership(ctx, args.userId);
  },
});

export const insertBootstrapUser = internalMutation({
  args: {
    email: v.string(),
    nome: v.string(),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const now = Date.now();
    const userId = await ctx.db.insert("users", {
      nome: args.nome,
      name: args.nome,
      email: args.email,
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: now,
      ultimo_acesso_em: now,
    });

    await ensureBootstrapMembership(ctx, userId);

    return userId;
  },
});

/* -------------------------------------------------------------------------
 * Administrador da Plataforma (ADR 0001 / D03 / Issue #30)
 * ---------------------------------------------------------------------- */

/**
 * Insere a conta do administrador da plataforma no banco de dados.
 * SEM NENHUM VÍNCULO na tabela `memberships`: o isolamento estrutural decorre
 * da ausência de vínculo de tenant.
 */
export const insertPlatformAdminUser = internalMutation({
  args: {
    email: v.string(),
    nome: v.string(),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("users", {
      nome: args.nome,
      name: args.nome,
      email: args.email,
      organizacao: "Plataforma",
      ativo: true,
      platform_admin: true,
      criado_em: now,
      ultimo_acesso_em: now,
    });
  },
});

/**
 * Sincroniza um administrador da plataforma existente, garantindo status ativo
 * e marcação platform_admin sem tocar em memberships (permanece sem vínculo).
 */
export const syncPlatformAdmin = internalMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      platform_admin: true,
      ativo: true,
      atualizado_em: Date.now(),
    });
    return null;
  },
});

/**
 * Bootstrap do Administrador da Plataforma (executado uma vez no deploy).
 *
 * Cria a conta com platform_admin: true, SEM NENHUMA LINHA em memberships.
 * É estritamente idempotente: se a conta já existir, apenas garante a marcação
 * e o status ativo sem duplicar ou adicionar qualquer vínculo.
 */
export const ensurePlatformAdmin = internalAction({
  args: {
    email: v.optional(v.string()),
    password: v.optional(v.string()),
  },
  returns: v.object({
    created: v.boolean(),
    email: v.string(),
  }),
  handler: async (ctx, args) => {
    const email = (
      args.email ??
      process.env.BOOTSTRAP_PLATFORM_ADMIN_EMAIL ??
      process.env.BOOTSTRAP_ADMIN_EMAIL ??
      DEFAULT_PLATFORM_ADMIN_EMAIL
    )
      .trim()
      .toLowerCase();
    const password = args.password ?? process.env.BOOTSTRAP_ADMIN_PASSWORD;

    if (!password || password.length < 8) {
      throw new Error(
        "Defina BOOTSTRAP_ADMIN_PASSWORD (min. 8 caracteres) para criar o administrador da plataforma.",
      );
    }

    const existingUserId = await ctx.runQuery(internal.bootstrap.getUserByEmail, { email });
    if (existingUserId) {
      await ctx.runMutation(internal.bootstrap.syncPlatformAdmin, {
        userId: existingUserId,
      });
      return { created: false, email };
    }

    await ctx.runMutation(internal.bootstrap.insertPlatformAdminUser, {
      email,
      nome: "Administrador da Plataforma",
    });

    await createAccount(ctx, {
      provider: "password",
      account: {
        id: email,
        secret: password,
      },
      profile: {
        email,
        name: "Administrador da Plataforma",
        nome: "Administrador da Plataforma",
        organizacao: "Plataforma",
        ativo: true,
        platform_admin: true,
        criado_em: Date.now(),
      },
    });

    return { created: true, email };
  },
});

/**
 * Cria o primeiro administrador em ambientes de desenvolvimento.
 * Requer BOOTSTRAP_ADMIN_PASSWORD nas variaveis de ambiente do deployment.
 */
export const ensureDevAdmin = internalAction({
  args: {
    email: v.optional(v.string()),
    password: v.optional(v.string()),
  },
  returns: v.object({
    created: v.boolean(),
    email: v.string(),
  }),
  handler: async (ctx, args) => {
    const email = (args.email ?? process.env.BOOTSTRAP_ADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL)
      .trim()
      .toLowerCase();
    const password = args.password ?? process.env.BOOTSTRAP_ADMIN_PASSWORD;

    if (!password || password.length < 8) {
      throw new Error(
        "Defina BOOTSTRAP_ADMIN_PASSWORD (min. 8 caracteres) para criar o admin inicial.",
      );
    }

    const existingUserId = await ctx.runQuery(internal.bootstrap.getUserByEmail, { email });
    if (existingUserId) {
      await ctx.runMutation(internal.bootstrap.syncBootstrapPermissions, {
        userId: existingUserId,
      });
      return { created: false, email };
    }

    await ctx.runMutation(internal.bootstrap.insertBootstrapUser, {
      email,
      nome: "Administrador",
    });

    await createAccount(ctx, {
      provider: "password",
      account: {
        id: email,
        secret: password,
      },
      profile: {
        email,
        name: "Administrador",
        nome: "Administrador",
        organizacao: "ONG OOPA",
        ativo: true,
        criado_em: Date.now(),
      },
    });

    return { created: true, email };
  },
});
