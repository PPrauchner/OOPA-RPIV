import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import {
  asUser,
  seedTwoOrganizations,
  type ConvexTestClient,
} from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

// ---------------------------------------------------------------------------
// Helpers locais
// ---------------------------------------------------------------------------

async function seedOccurrenceType(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
): Promise<Id<"occurrence_types">> {
  await ctx.db.insert("occurrence_types", {
    organization_id: organizationId,
    nome: "Correção/Retificação",
    categoria: "outro",
    requer_foto: false,
    gravidade_padrao: "info",
    ativo: true,
    criado_em: Date.now(),
  });

  return await ctx.db.insert("occurrence_types", {
    organization_id: organizationId,
    nome: "Consulta/Visualização",
    categoria: "rotina",
    requer_foto: false,
    gravidade_padrao: "info",
    ativo: true,
    criado_em: Date.now(),
  });
}

async function seedDogInOrg(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<Id<"dogs">> {
  return await ctx.db.insert("dogs", {
    organization_id: organizationId,
    nome: "Bolt",
    sexo: "macho",
    porte: "medio",
    castrado: false,
    vacinas_em_dia: false,
    status_atual: "na_ong",
    criado_em: Date.now(),
    criado_por: adminId,
  });
}

type OccurrenceExtra = {
  occurrenceId: Id<"occurrences">;
  typeId: Id<"occurrence_types">;
  dogId: Id<"dogs">;
};

async function populate(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<OccurrenceExtra> {
  const typeId = await seedOccurrenceType(ctx, organizationId);
  const dogId = await seedDogInOrg(ctx, organizationId, adminId);
  const occurrenceId = await ctx.db.insert("occurrences", {
    organization_id: organizationId,
    dog_id: dogId,
    occurrence_type_id: typeId,
    gravidade: "info",
    data_ocorrencia: Date.now(),
    descricao: "Ocorrência de teste",
    atribuivel_a_pessoa: false,
    registrado_por: adminId,
    criado_em: Date.now(),
  });
  return { occurrenceId, typeId, dogId };
}

async function setUpTwoOrgs(t: ConvexTestClient) {
  return await seedTwoOrganizations(t, populate);
}

// ---------------------------------------------------------------------------
// Testes de isolamento — as quatro formas (ADR 0001)
// ---------------------------------------------------------------------------

test("occurrences.get de outra ONG volta null, nunca o documento", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { occurrenceId } = a.extra;

  // A própria ONG A enxerga a ocorrência
  const fromOwnOrg = await asUser(t, a.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(fromOwnOrg?._id).toBe(occurrenceId);

  // A ONG B recebe null — indistinguível de ID inexistente
  const fromOtherOrg = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(fromOtherOrg).toBeNull();
});

test("occurrences.listAll nunca mistura ocorrências entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { occurrenceId: occurrenceIdA } = a.extra;
  const { occurrenceId: occurrenceIdB } = b.extra;

  // ONG A vê a sua, não vê a da ONG B
  const listFromOrgA = await asUser(t, a.adminId, (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 50, cursor: null },
    }),
  );
  const idsFromA = listFromOrgA.page.map((o) => o._id);
  expect(idsFromA).toContain(occurrenceIdA);
  expect(idsFromA).not.toContain(occurrenceIdB);

  // ONG B vê a sua, não vê a da ONG A
  const listFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 50, cursor: null },
    }),
  );
  const idsFromB = listFromOrgB.page.map((o) => o._id);
  expect(idsFromB).toContain(occurrenceIdB);
  expect(idsFromB).not.toContain(occurrenceIdA);
});

test("occurrences.listByDog da ONG B não retorna ocorrências do cão da ONG A", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { dogId } = a.extra;

  // ONG B tenta listar ocorrências do cão da ONG A — deve receber erro notFound
  await expect(
    asUser(t, b.adminId, (client) =>
      client.query(api.occurrences.listByDog, {
        dogId,
        paginationOpts: { numItems: 50, cursor: null },
      }),
    ),
  ).rejects.toThrow(/cão não encontrado/i);
});

test("occurrences.rectify de outra ONG é recusado com o mesmo erro de ID inexistente", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { occurrenceId } = a.extra;

  // A ONG B tenta retificar a ocorrência da ONG A
  // notFound("Ocorrência") gera "Ocorrência não encontrado." — regex cobre ambos os gêneros
  await expect(
    asUser(t, b.adminId, (client) =>
      client.mutation(api.occurrences.rectify, {
        originalId: occurrenceId,
        descricao: "Tentativa de retificação indevida",
      }),
    ),
  ).rejects.toThrow(/não encontrad/i);

  // O documento da ONG A permanece intacto
  const stillThere = await asUser(t, a.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(stillThere?._id).toBe(occurrenceId);
  expect(stillThere?.descricao).toBe("Ocorrência de teste");
});

test("cadeia de retificações fica visível somente para a ONG dona", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { occurrenceId } = a.extra;

  const rectificationId = await asUser(t, a.adminId, (client) =>
    client.mutation(api.occurrences.rectify, {
      originalId: occurrenceId,
      descricao: "Correção registrada dentro da ONG A",
    }),
  );

  const originalFromOrgA = await asUser(t, a.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(originalFromOrgA?.rectifications.map((item) => item._id)).toEqual([
    rectificationId,
  ]);

  const rectificationFromOrgA = await asUser(t, a.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId: rectificationId }),
  );
  expect(rectificationFromOrgA?.original_id).toBe(occurrenceId);

  const originalFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  const rectificationFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.get, { occurrenceId: rectificationId }),
  );
  expect(originalFromOrgB).toBeNull();
  expect(rectificationFromOrgB).toBeNull();

  const listFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 50, cursor: null },
    }),
  );
  expect(listFromOrgB.page.map((occurrence) => occurrence._id)).not.toContain(
    rectificationId,
  );
});

test("occurrences.create registra na ONG ativa sem o front informar organization_id", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { typeId, dogId } = a.extra;

  // Cria nova ocorrência sem passar organization_id — deve funcionar
  const newId = await asUser(t, a.adminId, (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: typeId,
      descricao: "Nova ocorrência via API pública",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
    }),
  );
  expect(newId).toBeTruthy();

  // A ONG B não enxerga a nova ocorrência da ONG A na listagem
  const listFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 50, cursor: null },
    }),
  );
  const idsFromOrgB = listFromOrgB.page.map((o) => o._id);
  expect(idsFromOrgB).not.toContain(newId);
});

test("occurrences.listAll com filtros não revela ocorrências de outra ONG", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await setUpTwoOrgs(t);
  const { occurrenceId: occurrenceIdA } = a.extra;

  // Ambas as ONGs têm ocorrências de categoria "rotina" e gravidade "info"
  // A ONG B deve ver apenas a sua, nunca a da ONG A
  const filteredFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 50, cursor: null },
      categoria: "rotina",
      gravidade: "info",
    }),
  );
  const idsFromOrgB = filteredFromOrgB.page.map((o) => o._id);
  expect(idsFromOrgB).not.toContain(occurrenceIdA);
});
