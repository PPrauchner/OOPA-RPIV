import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import {
  FIXTURE_PERSON_WITHOUT_ALERT,
  FIXTURE_PERSON_WITH_ALERT,
} from "../../support/testFixtures";
import {
  asUser,
  ensureTestOrganization,
  seedAdmin,
  seedBairro,
  seedTwoOrganizations,
  seedUser,
} from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

async function seedOccurrenceType(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    return await ctx.db.insert("occurrence_types", {
      organization_id: organizationId,
      nome: "Teste",
      categoria: "risco",
      requer_foto: false,
      gravidade_padrao: "media",
      ativo: true,
      criado_em: Date.now(),
    });
  });
}

async function seedDogForPerson(
  t: ReturnType<typeof convexTest>,
  personId: Id<"people">,
): Promise<Id<"dogs">> {
  return await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    return await ctx.db.insert("dogs", {
      organization_id: organizationId,
      microchip: "111111111111111",
      nome: "Rex",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "adotado",
      pessoa_atual_id: personId,
      criado_em: Date.now(),
    });
  });
}

test("create exige CPF unico e get oculta dados sensiveis", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const bairroId = await seedBairro(t, "Centro");
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "leitor@ong.local",
    permissions: ["people.read"],
  });

  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      ...FIXTURE_PERSON_WITHOUT_ALERT,
      bairro_id: bairroId,
    }),
  );

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.people.create, {
        ...FIXTURE_PERSON_WITHOUT_ALERT,
        bairro_id: bairroId,
      });
    }),
  ).rejects.toThrow(/cpf/i);

  const sensitive = await asUser(t, adminId, async (client) =>
    client.query(api.people.get, { personId }),
  );
  expect(sensitive?.sensitive?.cpf).toBe(FIXTURE_PERSON_WITHOUT_ALERT.cpf);
  expect(sensitive?.alert?.level).toBe("none");

  const basic = await asUser(t, readerId, async (client) =>
    client.query(api.people.get, { personId }),
  );
  expect(basic?.sensitive_hidden).toBe(true);
  expect(basic?.sensitive).toBeUndefined();
  expect(basic?.alert).toBeUndefined();
});

test("create exige RG unico (normalizado)", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const bairroId = await seedBairro(t, "Centro");

  await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      ...FIXTURE_PERSON_WITHOUT_ALERT,
      bairro_id: bairroId,
    }),
  );

  // Mesmo RG (com mascara diferente) mas CPF distinto deve conflitar no RG.
  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.people.create, {
        ...FIXTURE_PERSON_WITHOUT_ALERT,
        cpf: FIXTURE_PERSON_WITH_ALERT.cpf,
        rg: "1.234.567",
        bairro_id: bairroId,
      });
    }),
  ).rejects.toThrow(/rg/i);
});

test("formato inválido é recusado antes de conferir CPF duplicado", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, FIXTURE_PERSON_WITHOUT_ALERT),
  );

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.people.create, {
        ...FIXTURE_PERSON_WITHOUT_ALERT,
        rg: "123",
      }),
    ),
  ).rejects.toMatchObject({
    data: { code: "VALIDATION_ERROR", message: "RG deve ter entre 5 e 9 caracteres." },
  });
});

test("CPF cadastrado em outra ONG não é revelado nem impede o cadastro", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const cpf = "52998224725";

  await t.run(async (ctx) => {
    await ctx.db.insert("people", {
      organization_id: b.organizationId,
      nome_completo: "Pessoa da outra ONG",
      cpf,
      papeis: [],
      criado_em: Date.now(),
    });
  });

  const duplicate = await asUser(t, a.adminId, async (client) =>
    client.query(api.people.checkDuplicate, { cpf }),
  );
  expect(duplicate.cpf).toEqual({ exists: false, nome: null });

  const personId = await asUser(t, a.adminId, async (client) =>
    client.mutation(api.people.create, { nome_completo: "Pessoa da ONG A", cpf }),
  );
  expect(personId).toBeTruthy();
});

test("update aceita o próprio CPF sem colisão", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, FIXTURE_PERSON_WITHOUT_ALERT),
  );

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.people.update, {
        personId,
        ...FIXTURE_PERSON_WITHOUT_ALERT,
      }),
    ),
  ).resolves.toBeNull();
});

test("checkDuplicate sinaliza CPF e RG ja cadastrados", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const bairroId = await seedBairro(t, "Centro");

  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      ...FIXTURE_PERSON_WITHOUT_ALERT,
      bairro_id: bairroId,
    }),
  );

  const taken = await asUser(t, adminId, async (client) =>
    client.query(api.people.checkDuplicate, {
      cpf: FIXTURE_PERSON_WITHOUT_ALERT.cpf,
      rg: "1.234.567",
    }),
  );
  expect(taken.cpf.exists).toBe(true);
  expect(taken.cpf.nome).toBe(FIXTURE_PERSON_WITHOUT_ALERT.nome_completo);
  expect(taken.rg.exists).toBe(true);

  // A propria pessoa nao deve conflitar consigo mesma na edicao.
  const excluded = await asUser(t, adminId, async (client) =>
    client.query(api.people.checkDuplicate, {
      cpf: FIXTURE_PERSON_WITHOUT_ALERT.cpf,
      rg: FIXTURE_PERSON_WITHOUT_ALERT.rg,
      excludePersonId: personId,
    }),
  );
  expect(excluded.cpf.exists).toBe(false);
  expect(excluded.rg.exists).toBe(false);

  const free = await asUser(t, adminId, async (client) =>
    client.query(api.people.checkDuplicate, {
      cpf: FIXTURE_PERSON_WITH_ALERT.cpf,
      rg: FIXTURE_PERSON_WITH_ALERT.rg,
    }),
  );
  expect(free.cpf.exists).toBe(false);
  expect(free.rg.exists).toBe(false);
});

test("alerta vermelho e amarelo derivam de ocorrencias atribuiveis", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const bairroId = await seedBairro(t, "Centro");
  const occurrenceTypeId = await seedOccurrenceType(t);

  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      ...FIXTURE_PERSON_WITH_ALERT,
      bairro_id: bairroId,
    }),
  );
  const dogId = await seedDogForPerson(t, personId);

  await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    await ctx.db.insert("occurrences", {
      organization_id: organizationId,
      dog_id: dogId,
      pessoa_id: personId,
      atribuivel_a_pessoa: true,
      occurrence_type_id: occurrenceTypeId,
      gravidade: "media",
      data_ocorrencia: Date.now(),
      descricao: "Ocorrencia media",
      registrado_por: adminId,
      criado_em: Date.now(),
    });
  });

  const yellow = await asUser(t, adminId, async (client) =>
    client.query(api.people.get, { personId }),
  );
  expect(yellow?.alert?.level).toBe("yellow");
  expect(yellow?.alert?.media_count).toBe(1);

  await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    await ctx.db.insert("occurrences", {
      organization_id: organizationId,
      dog_id: dogId,
      pessoa_id: personId,
      atribuivel_a_pessoa: true,
      occurrence_type_id: occurrenceTypeId,
      gravidade: "alta",
      data_ocorrencia: Date.now(),
      descricao: "Ocorrencia alta",
      registrado_por: adminId,
      criado_em: Date.now(),
    });
  });

  const red = await asUser(t, adminId, async (client) =>
    client.query(api.people.get, { personId }),
  );
  expect(red?.alert?.level).toBe("red");
  expect(red?.alert?.alta_count).toBe(1);
});

test("list permite busca por CPF apenas com permissao sensivel", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "reader2@ong.local",
    permissions: ["people.read"],
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.people.create, FIXTURE_PERSON_WITHOUT_ALERT);
  });

  const adminList = await asUser(t, adminId, async (client) =>
    client.query(api.people.list, {
      paginationOpts: { numItems: 10, cursor: null },
      search: FIXTURE_PERSON_WITHOUT_ALERT.cpf,
    }),
  );
  expect(adminList.page).toHaveLength(1);
  expect(adminList.page[0]?.alert_level).toBe("none");

  const readerList = await asUser(t, readerId, async (client) =>
    client.query(api.people.list, {
      paginationOpts: { numItems: 10, cursor: null },
      search: FIXTURE_PERSON_WITHOUT_ALERT.cpf,
    }),
  );
  expect(readerList.page).toHaveLength(0);
});

test("list sem filtro sai do mais recente e inclui quem nao tem CPF", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    // "Zulmira" tem o CPF mais alto e entra primeiro; "Ana" nao tem CPF. Num
    // indice com `cpf` na segunda coluna, a ordem sairia por CPF e quem nao
    // tem o campo iria para o fim.
    await client.mutation(api.people.create, {
      nome_completo: "Zulmira",
      cpf: "52998224725",
    });
    await client.mutation(api.people.create, {
      nome_completo: "Bento",
      cpf: "39053344705",
    });
    await client.mutation(api.people.create, { nome_completo: "Ana" });
  });

  const lista = await asUser(t, adminId, async (client) =>
    client.query(api.people.list, {
      paginationOpts: { numItems: 10, cursor: null },
    }),
  );

  expect(lista.page.map((person) => person.nome_completo)).toEqual([
    "Ana",
    "Bento",
    "Zulmira",
  ]);
});
