/**
 * O seed que o Playwright consome (issue #74). Não é o seed de
 * desenvolvimento (`devSeeds.ts`, #19): aquele é para quem testa à mão e só
 * acrescenta; este **devolve a base a um estado conhecido** no início de cada
 * execução, para nenhuma asserção depender de resíduo de outra spec.
 *
 * O alcance é deliberadamente estreito: só as ONGs de slug `e2e-*` e a conta
 * `E2E_ACCOUNT_EMAIL`. O reset roda contra o deployment de desenvolvimento
 * configurado em `.env.local` — o mesmo onde alguém pode estar testando à mão
 * —, então apagar qualquer coisa fora desse recorte seria destruir trabalho
 * alheio.
 *
 * Tudo aqui é `internal*`: só `npx convex run` (com credencial de admin do
 * deployment) alcança o reset. Nenhum cliente do navegador consegue disparar.
 *
 * `internal*` protege do navegador, não de engano: o módulo vai para todo
 * deployment, e um `npx convex run --prod` recriaria a conta com senha em
 * produção — ou apagaria uma ONG real que tivesse recebido um slug `e2e-*`.
 * Por isso nada aqui roda sem `E2E_SEED_ENABLED=true` no **ambiente do
 * deployment**, ligado à mão só no de desenvolvimento.
 *
 * A senha vem de quem chama, a cada execução — o setup do Playwright sorteia
 * uma e a esquece no fim. Assim não há credencial nenhuma no repositório.
 */
import {
  createAccount,
  invalidateSessions,
  modifyAccountCredentials,
} from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { DataModel, Id } from "./_generated/dataModel";
// Builder interno: o reset atravessa as duas ONGs de e2e e a conta que as
// liga, fora de qualquer sessão de ONG — mesmo caso do bootstrap.
/* eslint-disable no-restricted-imports -- ver comentário acima */
import {
  internalAction,
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
/* eslint-enable no-restricted-imports */
import { E2E_ACCOUNT_EMAIL, E2E_ORGANIZATIONS } from "./e2eAccount";
import { validationError } from "./errors";
import { insertMembership } from "./lib/memberships";
import { purgeOrganizationBatch } from "./lib/organizationPurges";
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import { moduleMapToPermissions, SEED_PERMISSION_TEMPLATES } from "./permissions";
import { provisionNewOrganization } from "./seeds";

function requireE2eSeedEnabled() {
  if (process.env.E2E_SEED_ENABLED !== "true") {
    throw new Error(
      "Seed de e2e desligado neste deployment. No de desenvolvimento: " +
        "npx convex env set E2E_SEED_ENABLED true",
    );
  }
}

/**
 * Apaga um lote do que pertence às ONGs de e2e. Devolve `true` enquanto ainda
 * houver o que apagar: o reset chama de novo, cada lote na sua transação, para
 * não estourar o limite de escrita de uma mutation só.
 */
export const purgeBatch = internalMutation({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    requireE2eSeedEnabled();
    for (const { slug } of E2E_ORGANIZATIONS) {
      const organization = await findOrganizationBySlug(ctx, slug);
      if (!organization) continue;
      if (await purgeOrganizationBatch(ctx, organization._id)) {
        return true;
      }
    }
    return false;
  },
});

/**
 * Recria o estado conhecido sobre a base já limpa: as duas ONGs operantes e
 * provisionadas, o cão marcador de cada uma, e a conta com um vínculo
 * efetivo em cada — sem ONG escolhida, para entrar sempre na primeira.
 */
export const seedState = internalMutation({
  args: {},
  returns: v.object({ accountExists: v.boolean(), userId: v.id("users") }),
  handler: async (ctx) => {
    requireE2eSeedEnabled();
    const now = Date.now();
    const userId = await ensureAccountUser(ctx, now);
    const permissions = moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap);

    for (const seed of E2E_ORGANIZATIONS) {
      const organizationId = await ensureOperationalOrganization(ctx, seed, now);
      await provisionNewOrganization(ctx, organizationId);
      await ctx.db.insert("dogs", {
        organization_id: organizationId,
        nome: seed.dogName,
        sexo: "macho",
        porte: "medio",
        castrado: false,
        vacinas_em_dia: false,
        status_atual: "na_ong",
        criado_em: now,
      });
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: organizationId,
        permissions,
      });
    }

    const account = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) =>
        q.eq("provider", "password").eq("providerAccountId", E2E_ACCOUNT_EMAIL),
      )
      .unique();

    return { accountExists: account !== null, userId };
  },
});

async function ensureAccountUser(ctx: MutationCtx, now: number): Promise<Id<"users">> {
  const existing = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", E2E_ACCOUNT_EMAIL))
    .unique();
  const fields = {
    nome: "Conta E2E",
    name: "Conta E2E",
    organizacao: E2E_ORGANIZATIONS[0].nome,
    ativo: true,
    platform_admin: false,
    active_organization_id: undefined,
  };

  if (existing) {
    await ctx.db.patch("users", existing._id, { ...fields, atualizado_em: now });
    return existing._id;
  }
  return await ctx.db.insert("users", {
    ...fields,
    email: E2E_ACCOUNT_EMAIL,
    criado_em: now,
  });
}

async function ensureOperationalOrganization(
  ctx: MutationCtx,
  seed: (typeof E2E_ORGANIZATIONS)[number],
  now: number,
): Promise<Id<"organizations">> {
  const existing = await findOrganizationBySlug(ctx, seed.slug);
  if (!existing) {
    return await insertOrganization(ctx, {
      slug: seed.slug,
      nome: seed.nome,
      cidade: "Bagé",
    });
  }
  await ctx.db.patch("organizations", existing._id, {
    nome: seed.nome,
    situacao: "ativa",
    atualizado_em: now,
  });
  return existing._id;
}

/**
 * O ponto de entrada: `npx convex run e2eSeed:reset '{"password": "..."}'`.
 * Também derruba as sessões antigas da conta — estado de autenticação de
 * execução anterior não deve sobreviver ao reset.
 */
export const reset = internalAction({
  args: { password: v.string() },
  returns: v.object({ email: v.string() }),
  handler: async (ctx, args) => {
    requireE2eSeedEnabled();
    if (args.password.length < 8) {
      throw validationError("Senha deve ter pelo menos 8 caracteres.");
    }

    while (await ctx.runMutation(internal.e2eSeed.purgeBatch, {})) {
      // cada volta apaga um lote numa transação própria
    }

    const { accountExists, userId } = await ctx.runMutation(
      internal.e2eSeed.seedState,
      {},
    );
    const account = { id: E2E_ACCOUNT_EMAIL, secret: args.password };

    if (accountExists) {
      await modifyAccountCredentials<DataModel>(ctx, { provider: "password", account });
      await invalidateSessions<DataModel>(ctx, { userId });
    } else {
      await createAccount<DataModel>(ctx, {
        provider: "password",
        account,
        profile: {
          email: E2E_ACCOUNT_EMAIL,
          name: "Conta E2E",
          nome: "Conta E2E",
          organizacao: E2E_ORGANIZATIONS[0].nome,
          ativo: true,
          criado_em: Date.now(),
        },
      });
    }

    return { email: E2E_ACCOUNT_EMAIL };
  },
});
