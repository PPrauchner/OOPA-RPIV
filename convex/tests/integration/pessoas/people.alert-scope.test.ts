import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import type { Doc, Id } from "../../../_generated/dataModel";
import schema from "../../../schema";
import { asUser, seedTwoOrganizations } from "../../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

/**
 * Issue #38: o alerta de risco da pessoa e o historico pessoa-animal sao
 * calculados **so com dados da ONG ativa**. A regra de gravidade/atribuicao
 * nao muda; muda o conjunto de ocorrencias que entra na conta.
 */

const SHARED_CPF = "39053344705";

type OrgData = {
  personId: Id<"people">;
  dogId: Id<"dogs">;
  occurrenceTypeId: Id<"occurrence_types">;
};

async function seedTwoOrgsWithSamePerson() {
  const t = convexTest(schema, modules);
  const seeded = await seedTwoOrganizations<OrgData>(t, async (ctx, organizationId) => {
    const personId = await ctx.db.insert("people", {
      organization_id: organizationId,
      nome_completo: "Pessoa Em Duas ONGs",
      cpf: SHARED_CPF,
      papeis: [],
      criado_em: Date.now(),
    });
    const dogId = await ctx.db.insert("dogs", {
      organization_id: organizationId,
      nome: "Rex",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "adotado",
      pessoa_atual_id: personId,
      criado_em: Date.now(),
    });
    const occurrenceTypeId = await ctx.db.insert("occurrence_types", {
      organization_id: organizationId,
      nome: "Teste",
      categoria: "risco",
      requer_foto: false,
      gravidade_padrao: "media",
      ativo: true,
      criado_em: Date.now(),
    });
    return { personId, dogId, occurrenceTypeId };
  });
  return { t, ...seeded };
}

function occurrenceOf(
  organizationId: Id<"organizations">,
  registradoPor: Id<"users">,
  data: OrgData,
  gravidade: Doc<"occurrences">["gravidade"],
  overrides: Partial<Doc<"occurrences">> = {},
) {
  return {
    organization_id: organizationId,
    dog_id: data.dogId,
    pessoa_id: data.personId,
    atribuivel_a_pessoa: true,
    occurrence_type_id: data.occurrenceTypeId,
    gravidade,
    data_ocorrencia: Date.now(),
    descricao: `Ocorrencia ${gravidade}`,
    registrado_por: registradoPor,
    criado_em: Date.now(),
    ...overrides,
  };
}

test("a mesma pessoa tem alertas diferentes em ONGs diferentes, sem misturar ocorrencias", async () => {
  const { t, a, b } = await seedTwoOrgsWithSamePerson();

  await t.run(async (ctx) => {
    // Cada ONG registra a ocorrencia da propria pessoa...
    await ctx.db.insert(
      "occurrences",
      occurrenceOf(a.organizationId, a.adminId, a.extra, "alta"),
    );
    await ctx.db.insert(
      "occurrences",
      occurrenceOf(b.organizationId, b.adminId, b.extra, "media"),
    );
    // ...e cada uma tambem carimba uma ocorrencia na pessoa da outra. Se o
    // calculo filtrasse so por pessoa_id (sem a ONG), a ONG A somaria a media
    // da B e a ONG B somaria a alta da A, e o teste reprovaria.
    await ctx.db.insert(
      "occurrences",
      occurrenceOf(
        b.organizationId,
        b.adminId,
        { ...b.extra, personId: a.extra.personId },
        "media",
      ),
    );
    await ctx.db.insert(
      "occurrences",
      occurrenceOf(
        a.organizationId,
        a.adminId,
        { ...a.extra, personId: b.extra.personId },
        "alta",
      ),
    );
  });

  const inA = await asUser(t, a.adminId, (client) =>
    client.query(api.people.get, { personId: a.extra.personId }),
  );
  const inB = await asUser(t, b.adminId, (client) =>
    client.query(api.people.get, { personId: b.extra.personId }),
  );

  expect(inA?.alert?.level).toBe("red");
  expect(inA?.alert?.alta_count).toBe(1);
  expect(inA?.alert?.media_count).toBe(0);

  expect(inB?.alert?.level).toBe("yellow");
  expect(inB?.alert?.alta_count).toBe(0);
  expect(inB?.alert?.media_count).toBe(1);
});

test("ocorrencia de outra ONG nao acende nem revela alerta", async () => {
  const { t, a, b } = await seedTwoOrgsWithSamePerson();

  // Ocorrencia alta e atribuivel, mas registrada na ONG B apontando para a
  // pessoa da ONG A (dado inconsistente que o isolamento precisa absorver).
  await t.run(async (ctx) => {
    await ctx.db.insert(
      "occurrences",
      occurrenceOf(
        b.organizationId,
        b.adminId,
        { ...b.extra, personId: a.extra.personId },
        "alta",
      ),
    );
  });

  const inA = await asUser(t, a.adminId, (client) =>
    client.query(api.people.get, { personId: a.extra.personId }),
  );
  expect(inA?.alert?.level).toBe("none");
  expect(inA?.alert?.alta_count).toBe(0);
  expect(inA?.alert?.occurrences).toEqual([]);

  const list = await asUser(t, a.adminId, (client) =>
    client.query(api.people.list, { paginationOpts: { numItems: 50, cursor: null } }),
  );
  const row = list.page.find((p) => p._id === a.extra.personId);
  expect(row?.alert_level).toBe("none");
});

test("historico pessoa-animal mostra so vinculos da ONG ativa", async () => {
  const { t, a, b } = await seedTwoOrgsWithSamePerson();

  await t.run(async (ctx) => {
    await ctx.db.insert("person_dog_history", {
      organization_id: a.organizationId,
      dog_id: a.extra.dogId,
      pessoa_id: a.extra.personId,
      inicio: 1000,
      tipo_inicio: "adocao",
    });
    // Vinculo da ONG B apontando para a pessoa e o cao da ONG A.
    await ctx.db.insert("person_dog_history", {
      organization_id: b.organizationId,
      dog_id: a.extra.dogId,
      pessoa_id: a.extra.personId,
      inicio: 2000,
      tipo_inicio: "adocao",
    });
  });

  const person = await asUser(t, a.adminId, (client) =>
    client.query(api.people.get, { personId: a.extra.personId }),
  );
  expect(person?.history).toHaveLength(1);
  expect(person?.history[0].inicio).toBe(1000);

  const byDog = await asUser(t, a.adminId, (client) =>
    client.query(api.people.listHistoryByDog, { dogId: a.extra.dogId }),
  );
  expect(byDog).toHaveLength(1);
  expect(byDog[0].inicio).toBe(1000);

  const personOfB = await asUser(t, b.adminId, (client) =>
    client.query(api.people.get, { personId: b.extra.personId }),
  );
  expect(personOfB?.history).toEqual([]);
});
