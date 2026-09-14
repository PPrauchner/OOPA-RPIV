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

/**
 * Uma segunda ONG, para os testes de isolamento (dados de uma organizacao
 * nunca alcancaveis pela outra).
 */
export async function seedSecondOrganization(
  t: ConvexTestClient,
): Promise<Id<"organizations">> {
  return await t.run((ctx) =>
    ensureOrganization(ctx, {
      nome: "Outra ONG",
      cidade: "Pelotas",
      slug: SECOND_TEST_ORGANIZATION_SLUG,
    }),
  );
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

export async function asUser<TReturn>(
  t: ConvexTestClient,
  userId: Id<"users">,
  run: (apiClient: AuthenticatedTestClient) => Promise<TReturn>,
) {
  const client = t.withIdentity({ subject: `${userId}` });
  return await run(client);
}

export async function storeTestImage(t: ConvexTestClient): Promise<Id<"_storage">> {
  return await t.run(async (ctx) => {
    const file = new File(
      [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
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

/** Como `seedUser`, mas numa organizacao explicita — para testes de isolamento. */
export async function seedUserInOrganization(
  t: ConvexTestClient,
  organizationId: Id<"organizations">,
  args: {
    nome: string;
    email: string;
    permissions: Permission[];
    receber_alertas_resgate?: boolean;
    veterinario?: boolean;
  },
): Promise<Id<"users">> {
  return await t.run((ctx) => insertUserInOrganization(ctx, organizationId, args));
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
  const userId = await ctx.db.insert("users", {
    nome: args.nome,
    name: args.nome,
    email: args.email,
    organizacao: "ONG OOPA",
    ativo: true,
    receber_alertas_resgate: args.receber_alertas_resgate,
    veterinario: args.veterinario,
    criado_em: now,
  });

  await insertMembership(ctx, {
    user_id: userId,
    organization_id: organizationId,
    permissions: args.permissions,
  });

  return userId;
}

/* -------------------------------------------------------------------------
 * O harness de isolamento (issue #18)
 * ---------------------------------------------------------------------- */

/**
 * Uma ONG de teste já povoada: a organização, um administrador, um voluntário
 * e um bairro. `extra` é o que a lane povoou por conta própria — o harness
 * não adivinha o domínio de ninguém.
 */
export type OrganizacaoPovoada<TExtra> = {
  organizationId: Id<"organizations">;
  adminId: Id<"users">;
  voluntarioId: Id<"users">;
  bairroId: Id<"bairros">;
  extra: TExtra;
};

export type DuasOrganizacoes<TExtra> = {
  a: OrganizacaoPovoada<TExtra>;
  b: OrganizacaoPovoada<TExtra>;
};

/**
 * Duas ONGs povoadas — o harness que todas as lanes consomem. Sem ele nenhuma
 * lane consegue afirmar o que precisa afirmar: isolamento só se prova contra
 * uma segunda organização que existe e tem dado dentro.
 *
 * `povoar` roda **idêntico nas duas**, com a organização e o admin de cada
 * uma. É por ali que cada lane insere o dado do seu domínio, em vez de este
 * arquivo crescer um campo por tabela do sistema.
 *
 * As permissões vêm do vínculo, nunca da linha do usuário — o seam antigo
 * gravava a organização como texto livre e as permissões na conta, e isso
 * contradiz o modelo desde a #14.
 */
export async function seedDuasOrganizacoes<TExtra = undefined>(
  t: ConvexTestClient,
  povoar?: (
    ctx: MutationCtx,
    organizationId: Id<"organizations">,
    adminId: Id<"users">,
  ) => Promise<TExtra>,
): Promise<DuasOrganizacoes<TExtra>> {
  const adminPermissions = moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap);
  const voluntarioPermissions = moduleMapToPermissions(
    (SEED_PERMISSION_TEMPLATES[1] ?? SEED_PERMISSION_TEMPLATES[0]).moduleMap,
  );

  return await t.run(async (ctx) => {
    async function montar(
      sufixo: string,
      organizationId: Id<"organizations">,
    ): Promise<OrganizacaoPovoada<TExtra>> {
      const adminId = await insertUserInOrganization(ctx, organizationId, {
        nome: `Admin ONG ${sufixo.toUpperCase()}`,
        email: `admin-${sufixo}@ong.local`,
        permissions: adminPermissions,
      });
      const voluntarioId = await insertUserInOrganization(ctx, organizationId, {
        nome: `Voluntario ONG ${sufixo.toUpperCase()}`,
        email: `voluntario-${sufixo}@ong.local`,
        permissions: voluntarioPermissions,
      });
      const bairroId = await insertBairroInOrganization(
        ctx,
        organizationId,
        `Centro ${sufixo.toUpperCase()}`,
      );

      const extra = povoar
        ? await povoar(ctx, organizationId, adminId)
        : (undefined as TExtra);

      return { organizationId, adminId, voluntarioId, bairroId, extra };
    }

    const orgAId = await ensureTestOrganization(ctx);
    const orgBId = await ensureOrganization(ctx, {
      nome: "Outra ONG",
      cidade: "Pelotas",
      slug: SECOND_TEST_ORGANIZATION_SLUG,
    });

    return {
      a: await montar("a", orgAId),
      b: await montar("b", orgBId),
    };
  });
}
