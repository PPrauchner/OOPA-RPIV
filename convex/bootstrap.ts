import { createAccount } from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "./_generated/server";
import {
  getMembership,
  insertMembership,
  setMembershipPermissions,
} from "./lib/memberships";
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import { moduleMapToPermissions, SEED_PERMISSION_TEMPLATES } from "./permissions";

const DEFAULT_ADMIN_EMAIL = "admin@ong.local";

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

export const markUserAsPlatformAdmin = internalMutation({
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
 * Promove uma conta existente a platform_admin através de seu e-mail.
 * Uso no terminal: npx convex run bootstrap:promoteToPlatformAdmin '{"email": "seu@email.com"}'
 */
export const promoteToPlatformAdmin = internalMutation({
  args: { email: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .unique();
    if (!user) {
      throw new Error(`Usuário não encontrado para o e-mail: ${email}`);
    }
    await ctx.db.patch(user._id, {
      platform_admin: true,
      ativo: true,
      atualizado_em: Date.now(),
    });
    return null;
  },
});

const DEFAULT_PLATFORM_ADMIN_EMAIL = "platform-admin@sistema.local";

/**
 * Cria o administrador da plataforma em ambientes de desenvolvimento (ADR 0001 / D03).
 * Uso no terminal: npx convex run bootstrap:ensureDevPlatformAdmin '{"password": "senhaSegura123"}'
 */
export const ensureDevPlatformAdmin = internalAction({
  args: {
    email: v.optional(v.string()),
    password: v.optional(v.string()),
  },
  returns: v.object({
    created: v.boolean(),
    email: v.string(),
  }),
  handler: async (ctx, args) => {
    const email = (args.email ?? process.env.BOOTSTRAP_PLATFORM_ADMIN_EMAIL ?? DEFAULT_PLATFORM_ADMIN_EMAIL)
      .trim()
      .toLowerCase();
    const password = args.password ?? process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "admin1234";

    if (!password || password.length < 8) {
      throw new Error("Defina uma senha com no mínimo 8 caracteres.");
    }

    const existingUserId = await ctx.runQuery(internal.bootstrap.getUserByEmail, { email });
    if (existingUserId) {
      await ctx.runMutation(internal.bootstrap.markUserAsPlatformAdmin, {
        userId: existingUserId,
      });
      return { created: false, email };
    }

    await ctx.runMutation(internal.bootstrap.insertPlatformAdminUser, {
      email,
      nome: "Admin da Plataforma",
    });

    await createAccount(ctx, {
      provider: "password",
      account: {
        id: email,
        secret: password,
      },
      profile: {
        email,
        name: "Admin da Plataforma",
        nome: "Admin da Plataforma",
        organizacao: "Plataforma",
        ativo: true,
        criado_em: Date.now(),
      },
    });

    return { created: true, email };
  },
});
