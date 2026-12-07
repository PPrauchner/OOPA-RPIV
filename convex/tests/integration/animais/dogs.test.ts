import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import { FIXTURE_DOG, FIXTURE_MICROCHIP } from "../../support/testFixtures";
import { asUser, seedAdmin, seedUser, storeTestImage } from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const baseDogInput = {
  nome: FIXTURE_DOG.nome,
  especie: "cao" as const,
  sexo: FIXTURE_DOG.sexo,
  porte: FIXTURE_DOG.porte,
  castrado: FIXTURE_DOG.castrado,
  vacinas_em_dia: FIXTURE_DOG.vacinas_em_dia,
};

test("create exige foto de perfil e microchip unico", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.dogs.create, {
        ...baseDogInput,
        microchip: FIXTURE_MICROCHIP,
      } as never);
    }),
  ).rejects.toThrow();

  const dogId = await asUser(t, adminId, async (client) => {
    return await client.mutation(api.dogs.create, {
      ...baseDogInput,
      microchip: FIXTURE_MICROCHIP,
      foto_perfil_storage_id: storageId,
    });
  });

  expect(dogId).toBeTruthy();

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.dogs.create, {
        ...baseDogInput,
        microchip: FIXTURE_MICROCHIP,
        foto_perfil_storage_id: storageId,
      });
    }),
  ).rejects.toThrow(/microchip/i);
});

test("create grava especie gato e leitura preserva valor", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);
  const now = Date.now();

  const dogId = await asUser(t, adminId, async (client) => {
    return await client.mutation(api.dogs.create, {
      ...baseDogInput,
      especie: "gato",
      microchip: "222333444555666",
      foto_perfil_storage_id: storageId,
    });
  });

  const dog = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.get, { dogId, now }),
  );

  expect(dog?.especie).toBe("gato");
});

test("microchipExists bloqueia microchip ja cadastrado", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.create, {
      ...baseDogInput,
      microchip: "333444555666777",
      foto_perfil_storage_id: storageId,
    });
  });

  const taken = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.microchipExists, { microchip: "333444555666777" }),
  );
  expect(taken).toEqual({ exists: true, nome: FIXTURE_DOG.nome });

  const free = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.microchipExists, { microchip: "999888777666555" }),
  );
  expect(free).toEqual({ exists: false, nome: null });

  const partial = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.microchipExists, { microchip: "123" }),
  );
  expect(partial).toEqual({ exists: false, nome: null });
});

test("findByMicrochip retorna cao cadastrado", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);
  const now = Date.now();

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.create, {
      ...baseDogInput,
      microchip: "987654321098765",
      foto_perfil_storage_id: storageId,
    });
  });

  const found = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.findByMicrochip, {
      microchip: "987654321098765",
      now,
    }),
  );

  expect(found?.nome).toBe(FIXTURE_DOG.nome);
});

test("list filtra animais pelo status informado", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  const availableDogId = await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Disponível",
      microchip: "111222333444555",
      foto_perfil_storage_id: storageId,
    }),
  );
  const adoptedDogId = await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Já adotado",
      microchip: "555444333222111",
      foto_perfil_storage_id: storageId,
    }),
  );

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.changeStatus, {
      dogId: adoptedDogId,
      status: "adotado",
    });
  });

  const result = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.list, {
      paginationOpts: { numItems: 10, cursor: null },
      status: "na_ong",
      now: Date.now(),
    }),
  );

  expect(result.page.map((dog) => dog._id)).toContain(availableDogId);
  expect(result.page.map((dog) => dog._id)).not.toContain(adoptedDogId);
});

test("usuario sem dogs.read nao lista caes", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();
  const readerId = await seedUser(t, {
    nome: "Sem caes",
    email: "semcaes@ong.local",
    permissions: ["templates.manage"],
  });

  await expect(
    asUser(t, readerId, async (client) =>
      client.query(api.dogs.list, {
        paginationOpts: { numItems: 10, cursor: null },
        now,
      }),
    ),
  ).rejects.toThrow();
});

test("limite de fotos adicionais por cao", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const profileStorageId = await storeTestImage(t);

  const dogId = await asUser(t, adminId, async (client) => {
    return await client.mutation(api.dogs.create, {
      ...baseDogInput,
      microchip: "111222333444555",
      foto_perfil_storage_id: profileStorageId,
    });
  });

  for (let index = 0; index < 20; index += 1) {
    const storageId = await storeTestImage(t);
    await asUser(t, adminId, async (client) => {
      await client.mutation(api.dogPhotos.add, {
        dogId,
        storageId,
      });
    });
  }

  const overflowStorageId = await storeTestImage(t);
  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.dogPhotos.add, {
        dogId,
        storageId: overflowStorageId,
      });
    }),
  ).rejects.toThrow(/limite/i);
});

test("list sem filtro sai do mais recente, e nao agrupado por status", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  const primeiroId = await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Primeiro",
      microchip: "111222333444555",
      foto_perfil_storage_id: storageId,
    }),
  );
  const ultimoId = await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Último",
      microchip: "555444333222111",
      foto_perfil_storage_id: storageId,
    }),
  );

  // Muda o status do mais recente: num indice com `status_atual` na segunda
  // coluna, a lista sairia agrupada por status em vez de pela data.
  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.changeStatus, {
      dogId: ultimoId,
      status: "adotado",
    });
  });

  const result = await asUser(t, adminId, async (client) =>
    client.query(api.dogs.list, {
      paginationOpts: { numItems: 10, cursor: null },
      now: Date.now(),
    }),
  );

  expect(result.page.map((dog) => dog._id)).toEqual([ultimoId, primeiroId]);
});

test("create recusa microchip com formato invalido pela mensagem de formato, nao pela de unicidade", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.create, {
      ...baseDogInput,
      microchip: FIXTURE_MICROCHIP,
      foto_perfil_storage_id: storageId,
    });
  });

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.dogs.create, {
        ...baseDogInput,
        microchip: `${FIXTURE_MICROCHIP}6`,
        foto_perfil_storage_id: storageId,
      });
    }),
  ).rejects.toThrow("Microchip deve ter exatamente 15 dígitos numéricos.");

  const dogs = await t.run(async (ctx) => ctx.db.query("dogs").collect());
  expect(dogs).toHaveLength(1);
});

test("changeStatus para a mesma situacao nao grava auditoria nem altera o animal", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  const dogId = await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      microchip: FIXTURE_MICROCHIP,
      foto_perfil_storage_id: storageId,
    }),
  );

  const statusAudits = async () =>
    t.run(async (ctx) =>
      (await ctx.db.query("audit_logs").collect()).filter(
        (log) => log.action === "dogs.change_status",
      ),
    );

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.changeStatus, { dogId, status: "na_ong" });
  });

  expect(await statusAudits()).toHaveLength(0);
  const unchanged = await t.run(async (ctx) => ctx.db.get(dogId));
  expect(unchanged?.atualizado_em).toBeUndefined();

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.dogs.changeStatus, { dogId, status: "adotado" });
  });

  const audits = await statusAudits();
  expect(audits).toHaveLength(1);
  expect(audits[0]?.metadata).toEqual({ from: "na_ong", to: "adotado" });
});
