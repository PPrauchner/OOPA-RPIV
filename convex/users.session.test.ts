/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { insertMembership } from "./lib/memberships";
import { insertOrganization, patchOrganization } from "./lib/organizations";
import { moduleMapToPermissions, SEED_PERMISSION_TEMPLATES } from "./permissions";
import { asUser } from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const PERMISSOES_ADMIN = moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap);

async function criarOng(
  ctx: MutationCtx,
  slug: string,
  nome: string,
): Promise<Id<"organizations">> {
  return await insertOrganization(ctx, { nome, cidade: "Alegrete", slug });
}

async function criarConta(ctx: MutationCtx, email: string): Promise<Id<"users">> {
  return await ctx.db.insert("users", {
    nome: "Pessoa",
    name: "Pessoa",
    email,
    organizacao: "ONG",
    ativo: true,
    criado_em: Date.now(),
  });
}

function ongAtiva(t: ReturnType<typeof convexTest>, userId: Id<"users">) {
  return asUser(t, userId, (client) => client.query(api.users.activeOrganization, {}));
}

test("conta com um único vínculo efetivo entra direto na ONG dele", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const organizationId = await criarOng(ctx, "oopa", "ONG OOPA");
    const userId = await criarConta(ctx, "unica@ong.local");
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: PERMISSOES_ADMIN,
    });
    return userId;
  });

  const ativa = await ongAtiva(t, userId);

  expect(ativa?.slug).toBe("oopa");
  expect(ativa?.situacao).toBe("ativa");
});

test("vínculo pendente não vira ONG ativa", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const organizationId = await criarOng(ctx, "oopa", "ONG OOPA");
    const userId = await criarConta(ctx, "convidada@ong.local");
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: PERMISSOES_ADMIN,
      aceite: "pendente",
    });
    return userId;
  });

  expect(await ongAtiva(t, userId)).toBeNull();
});

test("vínculo desativado não vira ONG ativa", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const organizationId = await criarOng(ctx, "oopa", "ONG OOPA");
    const userId = await criarConta(ctx, "saiu@ong.local");
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: PERMISSOES_ADMIN,
      ativo: false,
    });
    return userId;
  });

  expect(await ongAtiva(t, userId)).toBeNull();
});

test("ONG suspensa não abre sessão de trabalho", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const organizationId = await criarOng(ctx, "oopa", "ONG OOPA");
    const userId = await criarConta(ctx, "suspensa@ong.local");
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: PERMISSOES_ADMIN,
    });
    await patchOrganization(ctx, organizationId, { situacao: "suspensa" });
    return userId;
  });

  expect(await ongAtiva(t, userId)).toBeNull();

  // Sem ONG ativa não há sessão de trabalho: a ação de domínio é recusada,
  // ainda que o vínculo em si continue ativo e aceito.
  await expect(
    asUser(t, userId, (client) =>
      client.query(api.dogs.list, {
        paginationOpts: { numItems: 10, cursor: null },
        now: Date.now(),
      }),
    ),
  ).rejects.toThrow();
});

test("com uma ONG suspensa e outra ativa, a sessão entra na ativa", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const suspensaId = await criarOng(ctx, "suspensa", "ONG Suspensa");
    const ativaId = await criarOng(ctx, "ativa", "ONG Ativa");
    const userId = await criarConta(ctx, "dois-vinculos@ong.local");

    // O vínculo com a ONG suspensa é o mais antigo — sem o filtro de situação
    // ele venceria o desempate e seria escolhido como ONG ativa.
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: suspensaId,
      permissions: PERMISSOES_ADMIN,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: ativaId,
      permissions: PERMISSOES_ADMIN,
    });

    await patchOrganization(ctx, suspensaId, { situacao: "suspensa" });
    return userId;
  });

  const ativa: Pick<Doc<"organizations">, "slug"> | null = await ongAtiva(t, userId);

  expect(ativa?.slug).toBe("ativa");
});

test("conta sem vínculo nenhum entra e não tem ONG ativa", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run((ctx) => criarConta(ctx, "sem-vinculo@ong.local"));

  expect(await ongAtiva(t, userId)).toBeNull();
});

test("a ONG escolhida vence o vínculo mais antigo", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const primeiraId = await criarOng(ctx, "primeira", "ONG Primeira");
    const segundaId = await criarOng(ctx, "segunda", "ONG Segunda");
    const userId = await criarConta(ctx, "escolheu@ong.local");

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: primeiraId,
      permissions: PERMISSOES_ADMIN,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: segundaId,
      permissions: PERMISSOES_ADMIN,
    });

    await ctx.db.patch(userId, { active_organization_id: segundaId });
    return userId;
  });

  const ativa = await ongAtiva(t, userId);

  expect(ativa?.slug).toBe("segunda");
});

test("escolha cujo vínculo deixou de ser efetivo cai no vínculo mais antigo", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const primeiraId = await criarOng(ctx, "primeira", "ONG Primeira");
    const saiuId = await criarOng(ctx, "saiu", "ONG de onde saiu");
    const userId = await criarConta(ctx, "desligada@ong.local");

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: primeiraId,
      permissions: PERMISSOES_ADMIN,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: saiuId,
      permissions: PERMISSOES_ADMIN,
      ativo: false,
    });

    await ctx.db.patch(userId, { active_organization_id: saiuId });
    return userId;
  });

  const ativa = await ongAtiva(t, userId);

  expect(ativa?.slug).toBe("primeira");
});

test("escolha em ONG suspensa cai no vínculo mais antigo operante", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const operanteId = await criarOng(ctx, "operante", "ONG Operante");
    const suspensaId = await criarOng(ctx, "suspensa", "ONG Suspensa");
    const userId = await criarConta(ctx, "suspendeu@ong.local");

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: operanteId,
      permissions: PERMISSOES_ADMIN,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: suspensaId,
      permissions: PERMISSOES_ADMIN,
    });

    await patchOrganization(ctx, suspensaId, { situacao: "suspensa" });
    await ctx.db.patch(userId, { active_organization_id: suspensaId });
    return userId;
  });

  const ativa = await ongAtiva(t, userId);

  expect(ativa?.slug).toBe("operante");
});

test("escolha apontando para ONG sem vínculo cai no vínculo mais antigo", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const propriaId = await criarOng(ctx, "propria", "ONG Própria");
    const alheiaId = await criarOng(ctx, "alheia", "ONG Alheia");
    const userId = await criarConta(ctx, "sem-vinculo-la@ong.local");

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: propriaId,
      permissions: PERMISSOES_ADMIN,
    });

    // Nunca houve vínculo com a ONG alheia — o campo apontar para ela não pode
    // abrir sessão nela.
    await ctx.db.patch(userId, { active_organization_id: alheiaId });
    return userId;
  });

  const ativa = await ongAtiva(t, userId);

  expect(ativa?.slug).toBe("propria");
});
