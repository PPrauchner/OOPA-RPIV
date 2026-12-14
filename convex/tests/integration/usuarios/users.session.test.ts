import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import type { Doc, Id } from "../../../_generated/dataModel";
import type { MutationCtx } from "../../../_generated/server";
import { insertMembership } from "../../../lib/memberships";
import { insertOrganization, patchOrganization } from "../../../lib/organizations";
import {
  moduleMapToPermissions,
  SEED_PERMISSION_TEMPLATES,
} from "../../../permissions";
import { asUser } from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const PERMISSOES_ADMIN = moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap);

/**
 * Marcos de `criado_em` para os testes que dependem do desempate por vínculo
 * mais antigo. Fixos, porque `Date.now()` dentro de um mesmo `t.run` empata.
 */
const VINCULO_MAIS_ANTIGO = 1_700_000_000_000;
const VINCULO_MAIS_NOVO = VINCULO_MAIS_ANTIGO + 60_000;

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

function minhasOngs(t: ReturnType<typeof convexTest>, userId: Id<"users">) {
  return asUser(t, userId, (client) => client.query(api.users.myOrganizations, {}));
}

test("conta desativada recebe erro, e não 'sem ONG ativa'", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const organizationId = await criarOng(ctx, "oopa", "ONG OOPA");
    const userId = await criarConta(ctx, "desativada@ong.local");
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: PERMISSOES_ADMIN,
    });
    // O cenário real: a conta tinha ONG e foi desativada depois.
    await ctx.db.patch(userId, { ativo: false });
    return userId;
  });

  await expect(ongAtiva(t, userId)).rejects.toThrow(/inativa/);
  await expect(minhasOngs(t, userId)).rejects.toThrow(/inativa/);
});

test("sem sessão, activeOrganization e myOrganizations não lançam", async () => {
  const t = convexTest(schema, modules);

  expect(await t.query(api.users.activeOrganization, {})).toBeNull();
  expect(await t.query(api.users.myOrganizations, {})).toEqual([]);
});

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
    //
    // `criado_em` é cravado, e não deixado por conta do relógio: os dois
    // `insertMembership` usam `Date.now()` e caem no mesmo milissegundo, o que
    // empata o desempate e deixa o teste verde por ordem de inserção — verde
    // até sem o filtro de situação, que é justamente o que ele deveria provar.
    const suspensaMembershipId = await insertMembership(ctx, {
      user_id: userId,
      organization_id: suspensaId,
      permissions: PERMISSOES_ADMIN,
    });
    await ctx.db.patch(suspensaMembershipId, { criado_em: VINCULO_MAIS_ANTIGO });

    const ativaMembershipId = await insertMembership(ctx, {
      user_id: userId,
      organization_id: ativaId,
      permissions: PERMISSOES_ADMIN,
    });
    await ctx.db.patch(ativaMembershipId, { criado_em: VINCULO_MAIS_NOVO });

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

function trocarPara(
  t: ReturnType<typeof convexTest>,
  userId: Id<"users">,
  organizationId: Id<"organizations">,
) {
  return asUser(t, userId, (client) =>
    client.mutation(api.users.setActiveOrganization, { organizationId }),
  );
}

test("myOrganizations lista só os vínculos efetivos em ONG operante", async () => {
  const t = convexTest(schema, modules);

  const userId = await t.run(async (ctx) => {
    const efetivaId = await criarOng(ctx, "efetiva", "ONG Efetiva");
    const pendenteId = await criarOng(ctx, "pendente", "ONG Pendente");
    const saiuId = await criarOng(ctx, "saiu", "ONG de onde saiu");
    const suspensaId = await criarOng(ctx, "suspensa", "ONG Suspensa");
    const userId = await criarConta(ctx, "varios@ong.local");

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: efetivaId,
      permissions: PERMISSOES_ADMIN,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: pendenteId,
      permissions: PERMISSOES_ADMIN,
      aceite: "pendente",
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: saiuId,
      permissions: PERMISSOES_ADMIN,
      ativo: false,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: suspensaId,
      permissions: PERMISSOES_ADMIN,
    });

    await patchOrganization(ctx, suspensaId, { situacao: "suspensa" });
    return userId;
  });

  const ongs = await minhasOngs(t, userId);

  expect(ongs.map((ong) => ong.slug)).toEqual(["efetiva"]);
});

test("trocar de ONG muda o contexto da sessão", async () => {
  const t = convexTest(schema, modules);

  const { userId, segundaId } = await t.run(async (ctx) => {
    const primeiraId = await criarOng(ctx, "primeira", "ONG Primeira");
    const segundaId = await criarOng(ctx, "segunda", "ONG Segunda");
    const userId = await criarConta(ctx, "troca@ong.local");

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

    return { userId, segundaId };
  });

  expect((await ongAtiva(t, userId))?.slug).toBe("primeira");

  await trocarPara(t, userId, segundaId);

  expect((await ongAtiva(t, userId))?.slug).toBe("segunda");
});

test("trocar para ONG sem vínculo efetivo é recusado, e do mesmo jeito que uma ONG inexistente", async () => {
  const t = convexTest(schema, modules);

  const { userId, alheiaId, inexistenteId } = await t.run(async (ctx) => {
    const propriaId = await criarOng(ctx, "propria", "ONG Própria");
    const alheiaId = await criarOng(ctx, "alheia", "ONG Alheia");
    const inexistenteId = await criarOng(ctx, "sumida", "ONG que sumiu");
    const userId = await criarConta(ctx, "alheia@ong.local");

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: propriaId,
      permissions: PERMISSOES_ADMIN,
    });

    await ctx.db.delete(inexistenteId);
    return { userId, alheiaId, inexistenteId };
  });

  const recusaAlheia = await trocarPara(t, userId, alheiaId).catch(
    (erro: Error) => erro,
  );
  const recusaInexistente = await trocarPara(t, userId, inexistenteId).catch(
    (erro: Error) => erro,
  );

  expect(recusaAlheia).toBeInstanceOf(Error);
  // "Nao revela": a ONG que existe e nao e minha responde igual a que nao
  // existe. Distinguir as duas entregaria a existencia de um tenant alheio.
  expect((recusaInexistente as Error).message).toBe((recusaAlheia as Error).message);

  expect((await ongAtiva(t, userId))?.slug).toBe("propria");
});

test("trocar para ONG suspensa é recusado", async () => {
  const t = convexTest(schema, modules);

  const { userId, suspensaId } = await t.run(async (ctx) => {
    const operanteId = await criarOng(ctx, "operante", "ONG Operante");
    const suspensaId = await criarOng(ctx, "suspensa", "ONG Suspensa");
    const userId = await criarConta(ctx, "suspensa-troca@ong.local");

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
    return { userId, suspensaId };
  });

  await expect(trocarPara(t, userId, suspensaId)).rejects.toThrow();
  expect((await ongAtiva(t, userId))?.slug).toBe("operante");
});

test("ONG gravada com slug e CNPJ fora da regra atual ainda abre sessão", async () => {
  const t = convexTest(schema, modules);

  // Linha legada: gravada antes da regra de hoje, direto no banco. Checar a
  // situação da ONG não pode revalidar o resto da linha.
  const userId = await t.run(async (ctx) => {
    const organizationId = await ctx.db.insert("organizations", {
      nome: "ONG Legada",
      cidade: "Alegrete",
      slug: "ONG Legada",
      cnpj: "123",
      situacao: "ativa",
      criado_em: Date.now(),
    });
    const userId = await criarConta(ctx, "legada@ong.local");
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: PERMISSOES_ADMIN,
    });
    return userId;
  });

  expect(await ongAtiva(t, userId)).not.toBeNull();
});
