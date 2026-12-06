import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import { BAIRRO_WARNING_MESSAGE } from "../../../lib/adoptions";
import {
  asUser,
  ensureSeeds,
  ensureTestOrganization,
  seedAdmin,
  seedBairro,
  seedOrganization,
  seedTwoOrganizations,
  seedUser,
  storeTestImage,
  storeTestPdf,
} from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

async function seedDog(t: ReturnType<typeof convexTest>, adminId: Id<"users">) {
  const storageId = await storeTestImage(t);
  return await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      microchip: "333333333333333",
      nome: "Bolt",
      especie: "cao",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      foto_perfil_storage_id: storageId,
    }),
  );
}

const adoptionPayload = {
  data_adocao: Date.now(),
  numero_termo_adocao: "TERM-001",
  confirmou_documentos: true,
  confirmou_orientacoes: true,
  condicoes_adocao: "Retornar em 30 dias se necessario.",
};

test("create exige confirmacoes e atualiza pessoa e historico", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor Adocao",
      cpf: "39053344705",
    }),
  );

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.adoptions.create, {
        dogId,
        personId,
        responsavel_ong_user_id: adminId,
        ...adoptionPayload,
        confirmou_documentos: false,
      });
    }),
  ).rejects.toThrow(/documentos/i);

  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.adoptions.create, {
      dogId,
      personId,
      responsavel_ong_user_id: adminId,
      ...adoptionPayload,
    }),
  );

  const dog = await t.run(async (ctx) => ctx.db.get("dogs", dogId));
  const occurrence = await t.run(async (ctx) =>
    ctx.db.get("occurrences", occurrenceId),
  );

  expect(dog?.pessoa_atual_id).toBe(personId);
  expect(dog?.status_atual).toBe("adotado");
  expect(occurrence?.adoption_payload?.numero_termo_adocao).toBe("TERM-001");
});

test("create rejeita animal ja adotado sem criar nova ocorrencia", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const firstPersonId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Primeiro Tutor",
      cpf: "39053344705",
    }),
  );
  const secondPersonId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Segundo Tutor",
      cpf: "52998224725",
    }),
  );

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.adoptions.create, {
      dogId,
      personId: firstPersonId,
      responsavel_ong_user_id: adminId,
      ...adoptionPayload,
    });
  });

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.adoptions.create, {
        dogId,
        personId: secondPersonId,
        responsavel_ong_user_id: adminId,
        ...adoptionPayload,
        numero_termo_adocao: "TERM-002",
      });
    }),
  ).rejects.toThrow(/disponível para adoção/i);

  const state = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    const dog = await ctx.db.get("dogs", dogId);
    const occurrences = await ctx.db
      .query("occurrences")
      .withIndex("by_organization_and_dog", (q) =>
        q.eq("organization_id", organizationId).eq("dog_id", dogId),
      )
      .collect();
    const history = await ctx.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (q) =>
        q.eq("organization_id", organizationId).eq("dog_id", dogId),
      )
      .collect();
    return { dog, occurrences, history };
  });

  expect(state.dog?.status_atual).toBe("adotado");
  expect(state.dog?.pessoa_atual_id).toBe(firstPersonId);
  expect(state.occurrences).toHaveLength(1);
  expect(state.history).toHaveLength(1);
});

test("evaluatePerson retorna alerta e warning de bairro", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const bairroId = await seedBairro(t, "Centro");
  const dogId = await seedDog(t, adminId);

  const oldPersonId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor Antigo",
      cpf: "52998224725",
      bairro_id: bairroId,
    }),
  );
  const newPersonId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor Novo",
      cpf: "15350946056",
      bairro_id: bairroId,
    }),
  );

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.adoptions.create, {
      dogId,
      personId: oldPersonId,
      responsavel_ong_user_id: adminId,
      ...adoptionPayload,
      numero_termo_adocao: "TERM-OLD",
    });
  });

  const storageId = await storeTestImage(t);
  await asUser(t, adminId, async (client) => {
    const types = await client.query(api.occurrenceTypes.list, {});
    const devolucaoType = types.find((type) => type.nome === "Devolução a ONG");
    await client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: devolucaoType!._id,
      descricao: "Devolucao por mudanca",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [storageId],
    });
  });

  const evaluation = await asUser(t, adminId, async (client) =>
    client.query(api.adoptions.evaluatePerson, { dogId, personId: newPersonId }),
  );

  expect(evaluation.bairro_warning.has_warning).toBe(true);
  expect(evaluation.bairro_warning.message).toBe(BAIRRO_WARNING_MESSAGE);
});

test("returnToOng encerra historico vigente", async () => {
  const t = convexTest(schema, modules);
  const organizationId = await seedOrganization(t);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor Devolucao",
      cpf: "39053344705",
    }),
  );
  const storageId = await storeTestImage(t);

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.adoptions.create, {
      dogId,
      personId,
      responsavel_ong_user_id: adminId,
      ...adoptionPayload,
    });
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.adoptions.returnToOng, {
      dogId,
      descricao: "Nao pode mais cuidar",
      photo_storage_ids: [storageId],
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
  expect(dog?.status_atual).toBe("na_ong");
  expect(history.every((entry) => entry.fim !== undefined)).toBe(true);
});

test("transferTutor troca pessoa atual", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personA = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor A",
      cpf: "39053344705",
    }),
  );
  const personB = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor B",
      cpf: "52998224725",
    }),
  );

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.adoptions.create, {
      dogId,
      personId: personA,
      responsavel_ong_user_id: adminId,
      ...adoptionPayload,
    });
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.adoptions.transferTutor, {
      dogId,
      newPersonId: personB,
      descricao: "Mudanca de responsavel familiar",
    });
  });

  const dog = await t.run(async (ctx) => ctx.db.get("dogs", dogId));
  expect(dog?.pessoa_atual_id).toBe(personB);
});

test("usuario sem create_adocao nao cria adocao", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const limitedId = await seedUser(t, {
    nome: "Sem adocao",
    email: "noadopt@ong.local",
    permissions: ["dogs.read", "people.read"],
  });
  const dogId = await seedDog(t, adminId);
  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, { nome_completo: "Tutor", cpf: "39053344705" }),
  );

  await expect(
    asUser(t, limitedId, async (client) => {
      await client.mutation(api.adoptions.create, {
        dogId,
        personId,
        responsavel_ong_user_id: adminId,
        ...adoptionPayload,
      });
    }),
  ).rejects.toThrow();
});

test("create aceita termo de adocao em pdf e disponibiliza a url na ocorrencia", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor com Termo",
      cpf: "39053344705",
    }),
  );
  const termoStorageId = await storeTestPdf(t);

  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.adoptions.create, {
      dogId,
      personId,
      responsavel_ong_user_id: adminId,
      ...adoptionPayload,
      termo_adocao_storage_id: termoStorageId,
    }),
  );

  const detail = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );

  expect(detail?.adoption_payload?.termo_adocao_url).toBeTruthy();
});

test("create rejeita termo de adocao acima de 8 MB", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor com Termo Grande",
      cpf: "39053344705",
    }),
  );
  const oversizedStorageId = await t.run(async (ctx) => {
    const file = new File([new Uint8Array(9 * 1024 * 1024)], "termo-grande.pdf", {
      type: "application/pdf",
    });
    return await ctx.storage.store(file);
  });

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.adoptions.create, {
        dogId,
        personId,
        responsavel_ong_user_id: adminId,
        ...adoptionPayload,
        termo_adocao_storage_id: oversizedStorageId,
      });
    }),
  ).rejects.toThrow(/8 MB/i);
});

/**
 * Desativar um membro desativa so o vinculo (issue #22): a conta segue ativa.
 * Quem saiu da ONG, e quem e de outra, nao e da equipe que responde pela
 * adocao — nem na lista, nem na gravacao.
 */
async function seedExMemberScenario(t: ReturnType<typeof convexTest>) {
  await ensureSeeds(t);
  const { a, b } = await seedTwoOrganizations(t);
  await asUser(t, a.adminId, async (client) =>
    client.mutation(api.users.deactivate, { userId: a.volunteerId }),
  );
  return { a, b };
}

test("listOngStaff lista so quem tem vinculo efetivo com a ONG", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedExMemberScenario(t);

  const exMember = await t.run(async (ctx) => ctx.db.get("users", a.volunteerId));
  expect(exMember?.ativo).toBe(true);

  const staff = await asUser(t, a.adminId, async (client) =>
    client.query(api.adoptions.listOngStaff, {}),
  );
  const staffIds = staff.map((member) => member._id);

  expect(staffIds).toContain(a.adminId);
  expect(staffIds).not.toContain(a.volunteerId);
  expect(staffIds).not.toContain(b.adminId);
  expect(staffIds).not.toContain(b.volunteerId);
});

test("create recusa responsavel que saiu da ONG ou e de outra", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedExMemberScenario(t);
  const dogId = await seedDog(t, a.adminId);
  const personId = await asUser(t, a.adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Tutor Responsavel",
      cpf: "39053344705",
    }),
  );

  for (const responsavel of [a.volunteerId, b.adminId]) {
    await expect(
      asUser(t, a.adminId, async (client) =>
        client.mutation(api.adoptions.create, {
          dogId,
          personId,
          responsavel_ong_user_id: responsavel,
          ...adoptionPayload,
        }),
      ),
    ).rejects.toThrow(/Responsavel ONG inválido/);
  }

  const dog = await t.run(async (ctx) => ctx.db.get("dogs", dogId));
  expect(dog?.status_atual).toBe("na_ong");
});
