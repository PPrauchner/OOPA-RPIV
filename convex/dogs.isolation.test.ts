/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "./_generated/api";
import { FIXTURE_USERS } from "./testFixtures";
import {
  asUser,
  ensureTestOrganization,
  seedSecondOrganization,
  seedUserInOrganization,
  storeTestImage,
} from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const baseDogInput = {
  nome: "Rex",
  especie: "cao" as const,
  sexo: "macho" as const,
  porte: "medio" as const,
  castrado: true,
  vacinas_em_dia: true,
};

/**
 * Prova o critério central da issue #16: uma ONG nunca alcança um documento
 * de outra por `_id`, e a recusa é indistinguível de "não existe" — o mesmo
 * `notFound` de um id genuinamente inexistente. `dogs` é o representante
 * escolhido; a cobertura de isolamento por domínio completa é trabalho das
 * lanes 3-6, não desta issue de fundação.
 */
async function setUpTwoOrganizations(t: ReturnType<typeof convexTest>) {
  const orgAId = await t.run(ensureTestOrganization);
  const orgBId = await seedSecondOrganization(t);

  const adminAId = await seedUserInOrganization(t, orgAId, {
    nome: "Admin ONG A",
    email: "admin-a@ong.local",
    permissions: FIXTURE_USERS.admin.permissions,
  });
  const adminBId = await seedUserInOrganization(t, orgBId, {
    nome: "Admin ONG B",
    email: "admin-b@ong.local",
    permissions: FIXTURE_USERS.admin.permissions,
  });

  return { orgAId, orgBId, adminAId, adminBId };
}

test("dogs.get de outra ONG volta null, nunca o documento", async () => {
  const t = convexTest(schema, modules);
  const { adminAId, adminBId } = await setUpTwoOrganizations(t);
  const storageId = await storeTestImage(t);
  const now = Date.now();

  const dogId = await asUser(t, adminAId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      foto_perfil_storage_id: storageId,
    }),
  );

  const fromOwnOrg = await asUser(t, adminAId, (client) =>
    client.query(api.dogs.get, { dogId, now }),
  );
  expect(fromOwnOrg?._id).toBe(dogId);

  const fromOtherOrg = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.get, { dogId, now }),
  );
  expect(fromOtherOrg).toBeNull();

  const foundByMicrochip = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.findByMicrochip, { microchip: "999999999999999", now }),
  );
  expect(foundByMicrochip).toBeNull();
});

test("dogs.update/changeStatus de outra ONG recusam com o mesmo notFound de um id inexistente", async () => {
  const t = convexTest(schema, modules);
  const { adminAId, adminBId } = await setUpTwoOrganizations(t);
  const storageId = await storeTestImage(t);

  const dogId = await asUser(t, adminAId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      foto_perfil_storage_id: storageId,
    }),
  );

  // Um id validamente formatado que nunca existiu em nenhuma ONG: cria e
  // apaga, para ter o mesmo formato de `Id<"dogs">` sem o documento existir.
  const nonexistentDogId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("dogs", {
      organization_id: (await ctx.db.query("organizations").first())!._id,
      nome: "Temp",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const updateOtherOrg = asUser(t, adminBId, (client) =>
    client.mutation(api.dogs.update, {
      dogId,
      ...baseDogInput,
    }),
  );
  const updateNonexistent = asUser(t, adminBId, (client) =>
    client.mutation(api.dogs.update, {
      dogId: nonexistentDogId,
      ...baseDogInput,
    }),
  );

  await expect(updateOtherOrg).rejects.toThrow(/animal não encontrado/i);
  await expect(updateNonexistent).rejects.toThrow(/animal não encontrado/i);

  await expect(
    asUser(t, adminBId, (client) =>
      client.mutation(api.dogs.changeStatus, { dogId, status: "adotado" }),
    ),
  ).rejects.toThrow(/animal não encontrado/i);

  // O documento da ONG A não foi tocado pela tentativa da ONG B.
  const now = Date.now();
  const stillInOrgA = await asUser(t, adminAId, (client) =>
    client.query(api.dogs.get, { dogId, now }),
  );
  expect(stillInOrgA?.status_atual).toBe("na_ong");
});

test("dogs.list da ONG B nunca inclui o cão da ONG A, mesmo com filtros de busca", async () => {
  const t = convexTest(schema, modules);
  const { adminAId, adminBId } = await setUpTwoOrganizations(t);
  const storageId = await storeTestImage(t);

  await asUser(t, adminAId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Rex da ONG A",
      porte: "medio",
      foto_perfil_storage_id: storageId,
    }),
  );

  const now = Date.now();

  // Listagem simples sem filtros
  const listFromOrgB = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.list, { paginationOpts: { numItems: 50, cursor: null }, now }),
  );
  expect(listFromOrgB.page).toHaveLength(0);

  // Listagem com filtro de busca por nome exato do cão da ONG A
  const searchFromOrgB = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.list, {
      paginationOpts: { numItems: 50, cursor: null },
      search: "Rex",
      now,
    }),
  );
  expect(searchFromOrgB.page).toHaveLength(0);

  // Listagem com filtro de status e porte
  const filterFromOrgB = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.list, {
      paginationOpts: { numItems: 50, cursor: null },
      status: "na_ong",
      porte: "medio",
      now,
    }),
  );
  expect(filterFromOrgB.page).toHaveLength(0);
});

test("dogs.microchipExists e findByMicrochip não revelam cão cadastrado em outra ONG", async () => {
  const t = convexTest(schema, modules);
  const { adminAId, adminBId } = await setUpTwoOrganizations(t);
  const storageId = await storeTestImage(t);
  const microchip = "982000123456789";
  const now = Date.now();

  await asUser(t, adminAId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Rex Secreto",
      microchip,
      foto_perfil_storage_id: storageId,
    }),
  );

  // A ONG A enxerga que o microchip existe e o nome do animal
  const existsInOrgA = await asUser(t, adminAId, (client) =>
    client.query(api.dogs.microchipExists, { microchip }),
  );
  expect(existsInOrgA).toEqual({ exists: true, nome: "Rex Secreto" });
  
  // A ONG B recebe exists: false e nome: null (não revela a existência em outra ONG)
  const existsInOrgB = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.microchipExists, { microchip }),
  );
  expect(existsInOrgB).toEqual({ exists: false, nome: null });

  // findByMicrochip da ONG B retorna null
  const findFromOrgB = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.findByMicrochip, { microchip, now }),
  );
  expect(findFromOrgB).toBeNull();
});

test("mesmo microchip pode ser cadastrado em ONGs distintas, mas conflita dentro da mesma ONG", async () => {
  const t = convexTest(schema, modules);
  const { adminAId, adminBId } = await setUpTwoOrganizations(t);
  const storageId = await storeTestImage(t);
  const microchip = "982000123456789";

  // Cadastro na ONG A com sucesso
  const dogA = await asUser(t, adminAId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Cão ONG A",
      microchip,
      foto_perfil_storage_id: storageId,
    }),
  );
  expect(dogA).toBeTruthy();

  // Tentativa de duplicar na mesma ONG A falha com conflito
  await expect(
    asUser(t, adminAId, (client) =>
      client.mutation(api.dogs.create, {
        ...baseDogInput,
        nome: "Duplicado ONG A",
        microchip,
        foto_perfil_storage_id: storageId,
      }),
    ),
  ).rejects.toThrow(/já existe um animal com este microchip/i);

  // ONG B consegue cadastrar o mesmo microchip sem conflito (escopado por tenant)
  const dogB = await asUser(t, adminBId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Cão ONG B",
      microchip,
      foto_perfil_storage_id: storageId,
    }),
  );
  expect(dogB).toBeTruthy();
  expect(dogB).not.toBe(dogA);
});

