import type { convexTest } from "convex-test";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { insertMembership } from "./lib/memberships";
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import {
  moduleMapToPermissions,
  SEED_PERMISSION_TEMPLATES,
  type Permission,
} from "./permissions";

export type ConvexTestClient = ReturnType<typeof convexTest>;
export type AuthenticatedTestClient = ReturnType<ConvexTestClient["withIdentity"]>;

export const TEST_ORGANIZATION_SLUG = "oopa";
export const SECOND_TEST_ORGANIZATION_SLUG = "outra-ong";

/** Cria (ou reaproveita) uma organizacao de teste por slug. */
export async function ensureOrganization(
  ctx: MutationCtx,
  args: { slug: string; nome: string; cidade: string },
): Promise<Id<"organizations">> {
  const existing = await findOrganizationBySlug(ctx, args.slug);
  return existing?._id ?? (await insertOrganization(ctx, args));
}

/** A ONG padrao dos testes — o vinculo precisa de uma organizacao para existir. */
export async function ensureTestOrganization(
  ctx: MutationCtx,
): Promise<Id<"organizations">> {
  return await ensureOrganization(ctx, {
    nome: "ONG OOPA",
    cidade: "Bagé",
    slug: TEST_ORGANIZATION_SLUG,
  });
}

export async function seedOrganization(
  t: ConvexTestClient,
): Promise<Id<"organizations">> {
  return await t.run(ensureTestOrganization);
}

export async function ensureSeeds(t: ConvexTestClient) {
  const adminId = await seedAdmin(t);
  await asUser(t, adminId, async (client) => {
    await client.mutation(api.seeds.seedAll, {});
  });
}

export async function seedAdmin(t: ConvexTestClient) {
  const now = Date.now();
  return await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    const userId = await ctx.db.insert("users", {
      nome: "Admin",
      name: "Admin",
      email: "admin@ong.local",
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: now,
    });

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap),
    });

    return userId;
  });
}

/** Cria um administrador da plataforma (ADR 0001 / D03): conta sem nenhum vinculo. */
export async function seedPlatformAdmin(t: ConvexTestClient): Promise<Id<"users">> {
  const now = Date.now();
  return await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      nome: "Admin da Plataforma",
      name: "Admin da Plataforma",
      email: "platform-admin@sistema.local",
      organizacao: "Plataforma",
      ativo: true,
      platform_admin: true,
      criado_em: now,
    });
  });
}

export async function asUser<TReturn>(
  t: ConvexTestClient,
  userId: Id<"users">,
  run: (apiClient: AuthenticatedTestClient) => Promise<TReturn>,
) {
  const client = t.withIdentity({ subject: `${userId}` });
  return await run(client);
}

/**
 * `marker` distingue arquivos entre si: a URL do storage no convex-test e o
 * sha256 do conteudo, entao dois PNGs identicos respondem a mesma URL e um
 * teste de isolamento nao conseguiria afirmar que cada ONG recebeu o seu.
 */
export async function storeTestImage(
  t: ConvexTestClient,
  marker = 0,
): Promise<Id<"_storage">> {
  return await t.run(async (ctx) => {
    const file = new File(
      [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, marker])],
      "test.png",
      {
        type: "image/png",
      },
    );
    return await ctx.storage.store(file);
  });
}

export async function storeTestPdf(t: ConvexTestClient): Promise<Id<"_storage">> {
  return await t.run(async (ctx) => {
    const file = new File(
      [new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52])],
      "termo.pdf",
      {
        type: "application/pdf",
      },
    );
    return await ctx.storage.store(file);
  });
}

export async function storeTestXml(
  t: ConvexTestClient,
  content: string,
): Promise<Id<"_storage">> {
  return await t.run(async (ctx) => {
    const file = new File([content], "nota.xml", { type: "application/xml" });
    return await ctx.storage.store(file);
  });
}

export async function seedBairro(
  t: ConvexTestClient,
  nome = "Centro",
): Promise<Id<"bairros">> {
  return await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    return await insertBairroInOrganization(ctx, organizationId, nome);
  });
}

export async function seedUser(
  t: ConvexTestClient,
  args: {
    nome: string;
    email: string;
    permissions: Permission[];
    receber_alertas_resgate?: boolean;
    veterinario?: boolean;
  },
): Promise<Id<"users">> {
  return await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    return await insertUserInOrganization(ctx, organizationId, args);
  });
}

async function insertBairroInOrganization(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  nome: string,
): Promise<Id<"bairros">> {
  return await ctx.db.insert("bairros", {
    organization_id: organizationId,
    nome,
    ativo: true,
    criado_em: Date.now(),
  });
}

/**
 * `organizacao` e o campo legado, texto livre, e ainda e comparacao de
 * autorizacao viva em `adoptions`, `appointments` e `adoptionFollowups`
 * (`owner.organizacao === actor.organizacao`). Enquanto essas comparacoes
 * existirem, grava-lo fixo faria os usuarios das duas ONGs do harness
 * compartilha-lo — e qualquer sonda sobre esses dominios cairia no ramo
 * permissivo, recebendo verde falso exatamente onde o isolamento ainda nao
 * existe. Por isso o nome vem da organizacao montada.
 */
async function insertUserInOrganization(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  args: {
    nome: string;
    email: string;
    permissions: Permission[];
    receber_alertas_resgate?: boolean;
    veterinario?: boolean;
  },
): Promise<Id<"users">> {
  const now = Date.now();
  const organization = await ctx.db.get("organizations", organizationId);
  if (!organization) {
    throw new Error(`organizacao ${organizationId} nao existe`);
  }

  const userId = await ctx.db.insert("users", {
    nome: args.nome,
    name: args.nome,
    email: args.email,
    organizacao: organization.nome,
    ativo: true,
    veterinario: args.veterinario,
    criado_em: now,
  });

  // `receber_alertas_resgate` desceu para o vinculo (issue #25): e preferencia
  // por ONG, entao uma fixture que a define esta definindo a desta organizacao.
  await insertMembership(ctx, {
    user_id: userId,
    organization_id: organizationId,
    permissions: args.permissions,
    receber_alertas_resgate: args.receber_alertas_resgate,
  });

  return userId;
}

/* -------------------------------------------------------------------------
 * O harness de isolamento (issue #18)
 * ---------------------------------------------------------------------- */

/**
 * As permissoes de um dos papeis do seed, pelo nome. Buscar por indice ja
 * trocou o voluntario pelo agente de prefeitura uma vez — e uma lane que
 * assuma permissao de voluntario mede outra coisa sem perceber.
 */
function permissionsOfTemplate(nome: string): Permission[] {
  const template = SEED_PERMISSION_TEMPLATES.find((item) => item.nome === nome);
  if (!template) {
    throw new Error(`nao ha template de permissao chamado "${nome}"`);
  }
  return moduleMapToPermissions(template.moduleMap);
}

/**
 * Uma ONG de teste ja povoada: a organizacao, um administrador, um voluntario
 * e um bairro. `extra` e o que a lane povoou por conta propria — o harness
 * nao adivinha o dominio de ninguem.
 */
export type SeededOrganization<TExtra> = {
  organizationId: Id<"organizations">;
  adminId: Id<"users">;
  volunteerId: Id<"users">;
  bairroId: Id<"bairros">;
  extra: TExtra;
};

export type TwoOrganizations<TExtra> = {
  a: SeededOrganization<TExtra>;
  b: SeededOrganization<TExtra>;
};

/**
 * Duas ONGs povoadas — o harness que todas as lanes consomem. Sem ele nenhuma
 * lane consegue afirmar o que precisa afirmar: isolamento so se prova contra
 * uma segunda organizacao que existe e tem dado dentro.
 *
 * `populate` roda **identico nas duas**, com a organizacao e o admin de cada
 * uma. E por ali que cada lane insere o dado do seu dominio, em vez de este
 * arquivo crescer um campo por tabela do sistema.
 *
 * As permissoes vem do vinculo, nunca da linha do usuario — o seam antigo
 * gravava a organizacao como texto livre e as permissoes na conta, e isso
 * contradiz o modelo desde a #14.
 */
export async function seedTwoOrganizations<TExtra = undefined>(
  t: ConvexTestClient,
  populate?: (
    ctx: MutationCtx,
    organizationId: Id<"organizations">,
    adminId: Id<"users">,
  ) => Promise<TExtra>,
): Promise<TwoOrganizations<TExtra>> {
  const adminPermissions = permissionsOfTemplate("Administrador ONG");
  const volunteerPermissions = permissionsOfTemplate("Voluntario de Campo");

  return await t.run(async (ctx) => {
    async function build(
      suffix: string,
      organizationId: Id<"organizations">,
    ): Promise<SeededOrganization<TExtra>> {
      const adminId = await insertUserInOrganization(ctx, organizationId, {
        nome: `Admin ONG ${suffix.toUpperCase()}`,
        email: `admin-${suffix}@ong.local`,
        permissions: adminPermissions,
      });
      const volunteerId = await insertUserInOrganization(ctx, organizationId, {
        nome: `Voluntario ONG ${suffix.toUpperCase()}`,
        email: `voluntario-${suffix}@ong.local`,
        permissions: volunteerPermissions,
      });
      const bairroId = await insertBairroInOrganization(
        ctx,
        organizationId,
        `Centro ${suffix.toUpperCase()}`,
      );

      const extra = populate
        ? await populate(ctx, organizationId, adminId)
        : (undefined as TExtra);

      return { organizationId, adminId, volunteerId, bairroId, extra };
    }

    const orgAId = await ensureTestOrganization(ctx);
    const orgBId = await ensureOrganization(ctx, {
      nome: "Outra ONG",
      cidade: "Pelotas",
      slug: SECOND_TEST_ORGANIZATION_SLUG,
    });

    return {
      a: await build("a", orgAId),
      b: await build("b", orgBId),
    };
  });
}
