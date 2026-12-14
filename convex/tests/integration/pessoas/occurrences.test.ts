import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { describe, expect, it, test } from "vitest";

import { api } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import {
  asUser,
  ensureSeeds,
  ensureTestOrganization,
  seedAdmin,
  seedBairro,
  seedOrganization,
  seedUser,
  storeTestImage,
} from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

async function seedDog(t: ReturnType<typeof convexTest>, adminId: Id<"users">) {
  const storageId = await storeTestImage(t);
  return await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      microchip: "222222222222222",
      nome: "Luna",
      especie: "gato",
      sexo: "femea",
      porte: "pequeno",
      castrado: true,
      vacinas_em_dia: true,
      foto_perfil_storage_id: storageId,
    }),
  );
}

async function seedPerson(t: ReturnType<typeof convexTest>, adminId: Id<"users">) {
  return await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Paula Tutora",
      cpf: "39053344705",
    }),
  );
}

async function getTypeId(
  t: ReturnType<typeof convexTest>,
  adminId: Id<"users">,
  nome: string,
): Promise<Id<"occurrence_types">> {
  const types = await asUser(t, adminId, async (client) =>
    client.query(api.occurrenceTypes.list, {}),
  );
  const type = types.find((item) => item.nome === nome);
  if (!type) {
    throw new Error(`Tipo ${nome} nao encontrado`);
  }
  return type._id;
}

test("create exige foto para tipo que requer foto e salva snapshot", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personId = await seedPerson(t, adminId);
  const bairroId = await seedBairro(t, "Centro");
  const resgateTypeId = await getTypeId(t, adminId, "Resgate na Rua");

  await t.run(async (ctx) => {
    await ctx.db.patch(dogId, { pessoa_atual_id: personId });
  });

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: resgateTypeId,
        descricao: "Sem foto",
        data_ocorrencia: Date.now(),
        photo_storage_ids: [],
      });
    }),
  ).rejects.toThrow(/foto/i);

  const storageId = await storeTestImage(t);
  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: resgateTypeId,
      descricao: "Resgate com foto",
      data_ocorrencia: Date.now(),
      bairro_id: bairroId,
      photo_storage_ids: [storageId],
    }),
  );

  const detail = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );

  expect(detail?.pessoa_snapshot?.nome_completo).toBe("Paula Tutora");
  expect(detail?.photos).toHaveLength(1);
});

test("usuario sem read_legal nao le ocorrencia legal", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "occ-reader@ong.local",
    permissions: ["dogs.read", "occurrences.read", "occurrences.create_rotina"],
  });
  const dogId = await seedDog(t, adminId);
  const legalTypeId = await getTypeId(t, adminId, "Denúncia de Maus-Tratos");
  const storageId = await storeTestImage(t);

  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: legalTypeId,
      descricao: "Denuncia",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [storageId],
    }),
  );

  await expect(
    asUser(t, readerId, async (client) =>
      client.query(api.occurrences.get, { occurrenceId }),
    ),
  ).rejects.toThrow();
});

test("retificacao cria ocorrencia com original_id", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const rotinaTypeId = await getTypeId(t, adminId, "Consulta/Visualização");

  const originalId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: rotinaTypeId,
      descricao: "Consulta original",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
    }),
  );

  const rectificationId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.rectify, {
      originalId,
      descricao: "Correcao do horario registrado",
    }),
  );

  const rectification = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId: rectificationId }),
  );
  const original = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId: originalId }),
  );
  const storedOriginal = await t.run(async (ctx) => ctx.db.get(originalId));
  const storedRectification = await t.run(async (ctx) => ctx.db.get(rectificationId));

  expect(rectification?.original_id).toBe(originalId);
  expect(rectification?.type_nome).toBe("Correção/Retificação");
  expect(rectification?.can_rectify).toBe(false);
  expect(storedRectification?.organization_id).toBe(storedOriginal?.organization_id);
  expect(original?.descricao).toBe("Consulta original");
  expect(original?.rectifications.map((item) => item._id)).toContain(rectificationId);
});

test("adocao atualiza historico vigente e pessoa atual", async () => {
  const t = convexTest(schema, modules);
  const organizationId = await seedOrganization(t);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const oldPersonId = await seedPerson(t, adminId);
  const newPersonId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Novo Tutor",
      cpf: "52998224725",
    }),
  );
  const adocaoTypeId = await getTypeId(t, adminId, "Adoção");

  await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    await ctx.db.patch(dogId, { pessoa_atual_id: oldPersonId, status_atual: "na_ong" });
    await ctx.db.insert("person_dog_history", {
      organization_id: organizationId,
      dog_id: dogId,
      pessoa_id: oldPersonId,
      inicio: Date.now() - 1000,
      tipo_inicio: "Resgate",
    });
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: adocaoTypeId,
      descricao: "Adocao formalizada",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
      new_pessoa_id: newPersonId,
    });
  });

  const dog = await t.run(async (ctx) => ctx.db.get("dogs", dogId));
  const history = await t.run(async (ctx) =>
    ctx.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (q) =>
        q.eq("organization_id", organizationId).eq("dog_id", dogId),
      )
      .collect(),
  );

  expect(dog?.pessoa_atual_id).toBe(newPersonId);
  expect(dog?.status_atual).toBe("adotado");
  expect(history.filter((entry) => entry.fim === undefined)).toHaveLength(1);
  expect(history.find((entry) => entry.fim === undefined)?.pessoa_id).toBe(newPersonId);
});

test("obito encerra guarda vigente, deixa sem guardiao e marca falecido", async () => {
  const t = convexTest(schema, modules);
  const organizationId = await seedOrganization(t);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const guardianId = await seedPerson(t, adminId);
  const obitoTypeId = await getTypeId(t, adminId, "Óbito");

  await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    await ctx.db.patch(dogId, { pessoa_atual_id: guardianId, status_atual: "adotado" });
    await ctx.db.insert("person_dog_history", {
      organization_id: organizationId,
      dog_id: dogId,
      pessoa_id: guardianId,
      inicio: Date.now() - 1000,
      tipo_inicio: "Adoção",
    });
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: obitoTypeId,
      descricao: "Animal veio a obito",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
    });
  });

  const dog = await t.run(async (ctx) => ctx.db.get("dogs", dogId));
  const history = await t.run(async (ctx) =>
    ctx.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (q) =>
        q.eq("organization_id", organizationId).eq("dog_id", dogId),
      )
      .collect(),
  );

  expect(dog?.pessoa_atual_id).toBeUndefined();
  expect(dog?.status_atual).toBe("falecido");
  expect(history).toHaveLength(1);
  expect(history[0]?.fim).toBeDefined();
  expect(history[0]?.tipo_fim).toBe("Óbito");
});

test("get oculta snapshot sensivel da pessoa sem people.read_sensitive", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "leitor-occ@ong.local",
    permissions: ["dogs.read", "occurrences.read", "occurrences.create_rotina"],
  });
  const dogId = await seedDog(t, adminId);
  const personId = await seedPerson(t, adminId);
  const typeId = await getTypeId(t, adminId, "Consulta/Visualização");

  await t.run(async (ctx) => {
    await ctx.db.patch(dogId, { pessoa_atual_id: personId });
  });

  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: typeId,
      descricao: "Consulta com tutor",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
    }),
  );

  const asReader = await asUser(t, readerId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(asReader?.pessoa_snapshot?.nome_completo).toBe("Paula Tutora");
  expect(asReader?.pessoa_snapshot?.cpf).toBeUndefined();

  const asAdmin = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(asAdmin?.pessoa_snapshot?.cpf).toBeDefined();
});

test("listAll retorna ocorrencias com filtros e nome do cao/pessoa", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personId = await seedPerson(t, adminId);
  const bairroId = await seedBairro(t, "Centro");
  const outroBairroId = await seedBairro(t, "Norte");
  const rotinaTypeId = await getTypeId(t, adminId, "Consulta/Visualização");
  const resgateTypeId = await getTypeId(t, adminId, "Resgate na Rua");

  await t.run(async (ctx) => {
    await ctx.db.patch(dogId, { pessoa_atual_id: personId });
  });

  await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: rotinaTypeId,
      descricao: "Consulta de rotina",
      data_ocorrencia: Date.now(),
      bairro_id: bairroId,
      photo_storage_ids: [],
    }),
  );

  const storageId = await storeTestImage(t);
  await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: resgateTypeId,
      descricao: "Resgate com risco",
      data_ocorrencia: Date.now(),
      bairro_id: outroBairroId,
      photo_storage_ids: [storageId],
    }),
  );

  const all = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 10, cursor: null },
    }),
  );
  expect(all.page).toHaveLength(2);
  const rotina = all.page.find((item) => item.type_nome === "Consulta/Visualização");
  expect(rotina?.dog_nome).toBe("Luna");
  expect(rotina?.pessoa_nome).toBe("Paula Tutora");
  expect(rotina?.bairro_nome).toBe("Centro");

  const filteredByCategoria = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 10, cursor: null },
      categoria: "risco",
    }),
  );
  expect(filteredByCategoria.page).toHaveLength(1);
  expect(filteredByCategoria.page[0]?.type_nome).toBe("Resgate na Rua");

  const filteredByBairro = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 10, cursor: null },
      bairro_id: bairroId,
    }),
  );
  expect(filteredByBairro.page).toHaveLength(1);
  expect(filteredByBairro.page[0]?.bairro_nome).toBe("Centro");
});

test("listAll oculta categoria de risco de quem nao tem read_legal", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "occ-listall-reader@ong.local",
    permissions: ["dogs.read", "occurrences.read", "occurrences.create_rotina"],
  });
  const dogId = await seedDog(t, adminId);
  const rotinaTypeId = await getTypeId(t, adminId, "Consulta/Visualização");
  const resgateTypeId = await getTypeId(t, adminId, "Resgate na Rua");
  const storageId = await storeTestImage(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: rotinaTypeId,
      descricao: "Consulta de rotina",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
    }),
  );

  await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: resgateTypeId,
      descricao: "Resgate com risco",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [storageId],
    }),
  );

  const asReader = await asUser(t, readerId, async (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 10, cursor: null },
    }),
  );
  expect(asReader.page).toHaveLength(1);
  expect(asReader.page[0]?.type_nome).toBe("Consulta/Visualização");

  const asAdmin = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.listAll, {
      paginationOpts: { numItems: 10, cursor: null },
    }),
  );
  expect(asAdmin.page).toHaveLength(2);
});

describe("Efeitos de Ocorrência na Guarda e Situação do Animal (Fatia B / #168)", () => {
  it("Transferência de Tutor atualiza guardião e fecha guarda anterior", async () => {
    const t = convexTest(schema, modules);
    await ensureSeeds(t);
    const adminId = await seedAdmin(t);
    const dogId = await seedDog(t, adminId);
    const tutor1 = await seedPerson(t, adminId);
    const tutor2 = await asUser(t, adminId, (c) =>
      c.mutation(api.people.create, { nome_completo: "Tutor Dois", cpf: "52998224725" }),
    );
    const transferTypeId = await getTypeId(t, adminId, "Transferência de Tutor");

    // Inicia com Tutor 1
    const adocaoTypeId = await getTypeId(t, adminId, "Adoção");
    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: adocaoTypeId,
        descricao: "Primeira adocao",
        data_ocorrencia: 1000,
        photo_storage_ids: [],
        new_pessoa_id: tutor1,
      }),
    );

    // Transfere para Tutor 2
    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: transferTypeId,
        descricao: "Transferencia formalizada",
        data_ocorrencia: 2000,
        photo_storage_ids: [],
        new_pessoa_id: tutor2,
      }),
    );

    const dog = await t.run((ctx) => ctx.db.get("dogs", dogId));
    const histories = await t.run((ctx) =>
      ctx.db
        .query("person_dog_history")
        .withIndex("by_organization_and_dog", (q) =>
          q.eq("organization_id", dog!.organization_id).eq("dog_id", dogId),
        )
        .collect(),
    );

    expect(dog?.pessoa_atual_id).toBe(tutor2);
    expect(dog?.status_atual).toBe("adotado");
    const vigentes = histories.filter((h) => h.fim === undefined);
    expect(vigentes).toHaveLength(1);
    expect(vigentes[0].pessoa_id).toBe(tutor2);
    const encerradas = histories.filter((h) => h.fim !== undefined);
    expect(encerradas).toHaveLength(1);
    expect(encerradas[0].pessoa_id).toBe(tutor1);
    expect(encerradas[0].fim).toBe(2000);
  });

  it("Devolução a ONG encerra a guarda e define status_atual como na_ong", async () => {
    const t = convexTest(schema, modules);
    await ensureSeeds(t);
    const adminId = await seedAdmin(t);
    const dogId = await seedDog(t, adminId);
    const tutorId = await seedPerson(t, adminId);
    const storageId = await storeTestImage(t);
    const adocaoTypeId = await getTypeId(t, adminId, "Adoção");
    const devolucaoTypeId = await getTypeId(t, adminId, "Devolução a ONG");

    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: adocaoTypeId,
        descricao: "Adocao",
        data_ocorrencia: 1000,
        photo_storage_ids: [],
        new_pessoa_id: tutorId,
      }),
    );

    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: devolucaoTypeId,
        descricao: "Devolucao a ONG",
        data_ocorrencia: 2000,
        photo_storage_ids: [storageId],
      }),
    );

    const dog = await t.run((ctx) => ctx.db.get("dogs", dogId));
    const histories = await t.run((ctx) =>
      ctx.db
        .query("person_dog_history")
        .withIndex("by_organization_and_dog", (q) =>
          q.eq("organization_id", dog!.organization_id).eq("dog_id", dogId),
        )
        .collect(),
    );

    expect(dog?.pessoa_atual_id).toBeUndefined();
    expect(dog?.status_atual).toBe("na_ong");
    expect(histories.filter((h) => h.fim === undefined)).toHaveLength(0);
    expect(histories[0].fim).toBe(2000);
    expect(histories[0].tipo_fim).toBe("Devolução a ONG");
  });

  it("Óbito encerra a guarda vigente e define status_atual como falecido", async () => {
    const t = convexTest(schema, modules);
    await ensureSeeds(t);
    const adminId = await seedAdmin(t);
    const dogId = await seedDog(t, adminId);
    const tutorId = await seedPerson(t, adminId);
    const adocaoTypeId = await getTypeId(t, adminId, "Adoção");
    const obitoTypeId = await getTypeId(t, adminId, "Óbito");

    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: adocaoTypeId,
        descricao: "Adocao",
        data_ocorrencia: 1000,
        photo_storage_ids: [],
        new_pessoa_id: tutorId,
      }),
    );

    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: obitoTypeId,
        descricao: "Falecimento",
        data_ocorrencia: 3000,
        photo_storage_ids: [],
      }),
    );

    const dog = await t.run((ctx) => ctx.db.get("dogs", dogId));
    const histories = await t.run((ctx) =>
      ctx.db
        .query("person_dog_history")
        .withIndex("by_organization_and_dog", (q) =>
          q.eq("organization_id", dog!.organization_id).eq("dog_id", dogId),
        )
        .collect(),
    );

    expect(dog?.pessoa_atual_id).toBeUndefined();
    expect(dog?.status_atual).toBe("falecido");
    expect(histories.filter((h) => h.fim === undefined)).toHaveLength(0);
    expect(histories[0].fim).toBe(3000);
    expect(histories[0].tipo_fim).toBe("Óbito");
  });

  it("Abandono Suspeito encerra a guarda vigente", async () => {
    const t = convexTest(schema, modules);
    await ensureSeeds(t);
    const adminId = await seedAdmin(t);
    const dogId = await seedDog(t, adminId);
    const tutorId = await seedPerson(t, adminId);
    const storageId = await storeTestImage(t);
    const adocaoTypeId = await getTypeId(t, adminId, "Adoção");
    const abandonoTypeId = await getTypeId(t, adminId, "Abandono Suspeito");

    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: adocaoTypeId,
        descricao: "Adocao",
        data_ocorrencia: 1000,
        photo_storage_ids: [],
        new_pessoa_id: tutorId,
      }),
    );

    await asUser(t, adminId, (c) =>
      c.mutation(api.occurrences.create, {
        dogId,
        occurrenceTypeId: abandonoTypeId,
        descricao: "Suspeita de abandono",
        data_ocorrencia: 4000,
        photo_storage_ids: [storageId],
      }),
    );

    const dog = await t.run((ctx) => ctx.db.get("dogs", dogId));
    const histories = await t.run((ctx) =>
      ctx.db
        .query("person_dog_history")
        .withIndex("by_organization_and_dog", (q) =>
          q.eq("organization_id", dog!.organization_id).eq("dog_id", dogId),
        )
        .collect(),
    );

    expect(dog?.pessoa_atual_id).toBeUndefined();
    expect(histories.filter((h) => h.fim === undefined)).toHaveLength(0);
    expect(histories[0].fim).toBe(4000);
    expect(histories[0].tipo_fim).toBe("Abandono Suspeito");
  });
});
