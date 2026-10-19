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
import type { DataModel, Doc, Id, TableNames } from "./_generated/dataModel";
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
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import { moduleMapToPermissions, SEED_PERMISSION_TEMPLATES } from "./permissions";
import { provisionNewOrganization } from "./seeds";

const PURGE_BATCH = 200;

function requireE2eSeedEnabled() {
  if (process.env.E2E_SEED_ENABLED !== "true") {
    throw new Error(
      "Seed de e2e desligado neste deployment. No de desenvolvimento: " +
        "npx convex env set E2E_SEED_ENABLED true",
    );
  }
}

/**
 * As tabelas que pertencem a uma ONG — derivado do schema, não listado à mão.
 * Pela chave, e não pelo tipo dela: um `organization_id` opcional também
 * entra, e a tabela nova sem entrada em `PURGES` quebra o typecheck.
 */
type OrganizationScopedTable = {
  [Table in TableNames]: "organization_id" extends keyof Doc<Table> ? Table : never;
}[TableNames];

type Purge = (ctx: MutationCtx, organizationId: Id<"organizations">) => Promise<number>;

async function deleteRows<Table extends TableNames>(
  ctx: MutationCtx,
  table: Table,
  rows: Doc<Table>[],
): Promise<number> {
  for (const row of rows) {
    await ctx.db.delete(table, row._id);
  }
  return rows.length;
}

/**
 * Um apagador por tabela de ONG. O `Record` sobre o tipo derivado é o que
 * obriga quem criar tabela nova com `organization_id` a vir aqui: sem a
 * entrada, o typecheck falha, em vez de o reset deixar resíduo calado.
 */
const PURGES: Record<OrganizationScopedTable, Purge> = {
  memberships: async (ctx, id) =>
    deleteRows(
      ctx,
      "memberships",
      await ctx.db
        .query("memberships")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  user_invites: async (ctx, id) =>
    deleteRows(
      ctx,
      "user_invites",
      await ctx.db
        .query("user_invites")
        .withIndex("by_organization_and_email", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  permission_templates: async (ctx, id) =>
    deleteRows(
      ctx,
      "permission_templates",
      await ctx.db
        .query("permission_templates")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  dogs: async (ctx, id) =>
    deleteRows(
      ctx,
      "dogs",
      await ctx.db
        .query("dogs")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  dog_photos: async (ctx, id) =>
    deleteRows(
      ctx,
      "dog_photos",
      await ctx.db
        .query("dog_photos")
        .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  people: async (ctx, id) =>
    deleteRows(
      ctx,
      "people",
      await ctx.db
        .query("people")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  bairros: async (ctx, id) =>
    deleteRows(
      ctx,
      "bairros",
      await ctx.db
        .query("bairros")
        .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  occurrence_types: async (ctx, id) =>
    deleteRows(
      ctx,
      "occurrence_types",
      await ctx.db
        .query("occurrence_types")
        .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  occurrences: async (ctx, id) =>
    deleteRows(
      ctx,
      "occurrences",
      await ctx.db
        .query("occurrences")
        .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  occurrence_photos: async (ctx, id) =>
    deleteRows(
      ctx,
      "occurrence_photos",
      await ctx.db
        .query("occurrence_photos")
        .withIndex("by_organization_and_occurrence", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  private_files: async (ctx, id) =>
    deleteRows(
      ctx,
      "private_files",
      await ctx.db
        .query("private_files")
        .withIndex("by_organization_storage_kind", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  person_dog_history: async (ctx, id) =>
    deleteRows(
      ctx,
      "person_dog_history",
      await ctx.db
        .query("person_dog_history")
        .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  notifications: async (ctx, id) =>
    deleteRows(
      ctx,
      "notifications",
      await ctx.db
        .query("notifications")
        .withIndex("by_organization_and_user_unread", (q) =>
          q.eq("organization_id", id),
        )
        .take(PURGE_BATCH),
    ),
  audit_logs: async (ctx, id) =>
    deleteRows(
      ctx,
      "audit_logs",
      await ctx.db
        .query("audit_logs")
        .withIndex("by_organization_and_created_at", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  public_reports: async (ctx, id) =>
    deleteRows(
      ctx,
      "public_reports",
      await ctx.db
        .query("public_reports")
        .withIndex("by_organization_and_status", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  rescue_requests: async (ctx, id) =>
    deleteRows(
      ctx,
      "rescue_requests",
      await ctx.db
        .query("rescue_requests")
        .withIndex("by_organization_and_status", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  castration_requests: async (ctx, id) =>
    deleteRows(
      ctx,
      "castration_requests",
      await ctx.db
        .query("castration_requests")
        .withIndex("by_organization_and_status", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  organization_settings: async (ctx, id) =>
    deleteRows(
      ctx,
      "organization_settings",
      await ctx.db
        .query("organization_settings")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  services: async (ctx, id) =>
    deleteRows(
      ctx,
      "services",
      await ctx.db
        .query("services")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  supplies: async (ctx, id) =>
    deleteRows(
      ctx,
      "supplies",
      await ctx.db
        .query("supplies")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  service_appointments: async (ctx, id) =>
    deleteRows(
      ctx,
      "service_appointments",
      await ctx.db
        .query("service_appointments")
        .withIndex("by_organization_and_date", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  medical_records: async (ctx, id) =>
    deleteRows(
      ctx,
      "medical_records",
      await ctx.db
        .query("medical_records")
        .withIndex("by_organization_and_date", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  adoption_followups: async (ctx, id) =>
    deleteRows(
      ctx,
      "adoption_followups",
      await ctx.db
        .query("adoption_followups")
        .withIndex("by_organization_and_due", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
};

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
      for (const purge of Object.values(PURGES)) {
        if ((await purge(ctx, organization._id)) > 0) {
          return true;
        }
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
