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

test("dogs.list da ONG B nunca inclui o cão da ONG A", async () => {
  const t = convexTest(schema, modules);
  const { adminAId, adminBId } = await setUpTwoOrganizations(t);
  const storageId = await storeTestImage(t);

  await asUser(t, adminAId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      foto_perfil_storage_id: storageId,
    }),
  );

  const now = Date.now();
  const listFromOrgB = await asUser(t, adminBId, (client) =>
    client.query(api.dogs.list, { paginationOpts: { numItems: 50, cursor: null }, now }),
  );

  expect(listFromOrgB.page).toHaveLength(0);
});
