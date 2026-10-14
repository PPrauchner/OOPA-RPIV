/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { assertIsolationContract, type Probe } from "./isolationContract";
import { insertMembership } from "./lib/memberships";
import { FIXTURE_DOG } from "./testFixtures";
import { asUser, seedTwoOrganizations, storeTestImage } from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

/**
 * `dogs` é o primeiro domínio a consumir o contrato de isolamento (#18). Este
 * arquivo não escreve asserção nenhuma à mão: declara a **tabela de funções**
 * do domínio e entrega ao helper, que afirma as quatro formas. As lanes 3–6
 * fazem o mesmo com os domínios delas.
 */

type DogTarget = {
  dogId: Id<"dogs">;
  microchip: string;
};

const MICROCHIP_ORG_A = "111111111111111";
const MICROCHIP_ORG_B = "222222222222222";
const MICROCHIP_MISSING = "999999999999999";

/** Campos obrigatórios de `dogs.create` que os testes abaixo não variam. */
const baseDogInput = {
  nome: FIXTURE_DOG.nome,
  especie: "cao" as const,
  sexo: FIXTURE_DOG.sexo,
  porte: FIXTURE_DOG.porte,
  castrado: FIXTURE_DOG.castrado,
  vacinas_em_dia: FIXTURE_DOG.vacinas_em_dia,
};

function baseDog(organizationId: Id<"organizations">, microchip: string) {
  return {
    organization_id: organizationId,
    nome: FIXTURE_DOG.nome,
    microchip,
    sexo: FIXTURE_DOG.sexo,
    porte: FIXTURE_DOG.porte,
    castrado: FIXTURE_DOG.castrado,
    vacinas_em_dia: FIXTURE_DOG.vacinas_em_dia,
    status_atual: FIXTURE_DOG.status_atual,
    criado_em: Date.now(),
  };
}

test("dogs respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();
  const fotoId = await storeTestImage(t);

  // O harness povoa as duas ONGs igual — é o ponto dele. O cão da ONG B ganha
  // depois um microchip próprio: a unicidade é por organização, e a sonda de
  // busca precisa de um número que só exista do outro lado da fronteira.
  const { a, b } = await seedTwoOrganizations(t, (ctx, organizationId) =>
    ctx.db.insert("dogs", baseDog(organizationId, MICROCHIP_ORG_A)),
  );

  await t.run(async (ctx) => {
    await ctx.db.patch(b.extra, { microchip: MICROCHIP_ORG_B });
  });

  // Um id validamente formatado que nunca existiu em nenhuma ONG: cria e
  // apaga, para ter o mesmo formato de `Id<"dogs">` sem o documento existir.
  const missingDogId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert(
      "dogs",
      baseDog(a.organizationId, MICROCHIP_MISSING),
    );
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<DogTarget>[] = [
    {
      name: "dogs.list",
      form: "does-not-list",
      call: (client) =>
        client.query(api.dogs.list, {
          paginationOpts: { numItems: 50, cursor: null },
          now,
        }),
      resultIds: (result) =>
        (result as { page: { _id: string }[] }).page.map((dog) => dog._id),
    },
    {
      name: "dogs.list (busca por microchip)",
      form: "does-not-list",
      call: (client, target) =>
        client.query(api.dogs.list, {
          paginationOpts: { numItems: 50, cursor: null },
          search: target.microchip,
          now,
        }),
      resultIds: (result) =>
        (result as { page: { _id: string }[] }).page.map((dog) => dog._id),
    },
    {
      name: "dogs.get",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.dogs.get, { dogId: target.dogId, now }),
    },
    {
      name: "dogs.findByMicrochip",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.dogs.findByMicrochip, { microchip: target.microchip, now }),
    },
    {
      name: "dogs.update",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.dogs.update, {
          dogId: target.dogId,
          nome: "Renomeado pela outra ONG",
          especie: "cao",
          sexo: "macho",
          porte: "medio",
          castrado: true,
          vacinas_em_dia: true,
        }),
    },
    {
      name: "dogs.changeStatus",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.dogs.changeStatus, {
          dogId: target.dogId,
          status: "adotado",
        }),
    },
    // As duas sondas abaixo são a forma que o ADR 0001 nomeia como a mais
    // fácil de esquecer: a operação é permitida, e é o *resultado* dela que
    // denunciaria o registro alheio. A unicidade do microchip é por
    // organização, então cadastrar com o número da ONG B tem que passar
    // exatamente como cadastrar com um número que ninguém usa — um conflito
    // aqui entregaria o cão da outra ONG sem devolvê-lo.
    {
      name: "dogs.microchipExists",
      form: "does-not-reveal",
      call: (client, target) =>
        client.query(api.dogs.microchipExists, { microchip: target.microchip }),
    },
    {
      name: "dogs.create (unicidade do microchip)",
      form: "does-not-reveal",
      call: (client, target) =>
        client.mutation(api.dogs.create, {
          ...baseDogInput,
          microchip: target.microchip,
          nome: "Cadastro na ONG A",
          foto_perfil_storage_id: fotoId,
        }),
      // O id de cada cadastro é diferente por natureza; o que a quarta forma
      // mede aqui é que os dois cadastros deram certo do mesmo jeito.
      normalize: () => "cadastrado",
    },
  ];

  await assertIsolationContract<DogTarget>(t, {
    domain: "dogs",
    actor: a.adminId,
    ownTarget: { dogId: a.extra, microchip: MICROCHIP_ORG_A },
    otherOrgTarget: { dogId: b.extra, microchip: MICROCHIP_ORG_B },
    missingTarget: { dogId: missingDogId, microchip: MICROCHIP_MISSING },
    targetId: (target) => target.dogId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const dog = await ctx.db.get("dogs", b.extra);
        return dog ? { nome: dog.nome, status_atual: dog.status_atual } : null;
      }),
  });
});

test("dogs.microchipExists e findByMicrochip não revelam cão cadastrado em outra ONG", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const storageId = await storeTestImage(t);
  const microchip = "982000123456789";
  const now = Date.now();

  await asUser(t, a.adminId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Rex Secreto",
      microchip,
      foto_perfil_storage_id: storageId,
    }),
  );

  // A ONG A enxerga que o microchip existe e o nome do animal
  const existsInOrgA = await asUser(t, a.adminId, (client) =>
    client.query(api.dogs.microchipExists, { microchip }),
  );
  expect(existsInOrgA).toEqual({ exists: true, nome: "Rex Secreto" });

  // A ONG B recebe exists: false e nome: null (não revela a existência em outra ONG)
  const existsInOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.dogs.microchipExists, { microchip }),
  );
  expect(existsInOrgB).toEqual({ exists: false, nome: null });

  // findByMicrochip da ONG B retorna null
  const findFromOrgB = await asUser(t, b.adminId, (client) =>
    client.query(api.dogs.findByMicrochip, { microchip, now }),
  );
  expect(findFromOrgB).toBeNull();
});

test("mesmo microchip pode ser cadastrado em ONGs distintas, mas conflita dentro da mesma ONG", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const storageId = await storeTestImage(t);
  const microchip = "982000123456789";

  // Cadastro na ONG A com sucesso
  const dogA = await asUser(t, a.adminId, (client) =>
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
    asUser(t, a.adminId, (client) =>
      client.mutation(api.dogs.create, {
        ...baseDogInput,
        nome: "Duplicado ONG A",
        microchip,
        foto_perfil_storage_id: storageId,
      }),
    ),
  ).rejects.toThrow(/já existe um animal com este microchip/i);

  // ONG B consegue cadastrar o mesmo microchip sem conflito (escopado por tenant)
  const dogB = await asUser(t, b.adminId, (client) =>
    client.mutation(api.dogs.create, {
      ...baseDogInput,
      nome: "Cão ONG B",
      microchip,
      foto_perfil_storage_id: storageId,
    }),
  );
  expect(dogB).toBeTruthy();
  expect(dogB).not.toBe(dogA);

  for (const [adminId, dogId] of [
    [a.adminId, dogA],
    [b.adminId, dogB],
  ] as const) {
    const encontrado = await asUser(t, adminId, (client) =>
      client.query(api.dogs.findByMicrochip, { microchip, now: Date.now() }),
    );
    expect(encontrado?._id).toBe(dogId);
  }
});

test("busca pelo mesmo microchip acompanha a troca da ONG ativa", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t, (ctx, organizationId) =>
    ctx.db.insert("dogs", baseDog(organizationId, MICROCHIP_ORG_A)),
  );
  await t.run((ctx) =>
    insertMembership(ctx, {
      user_id: a.adminId,
      organization_id: b.organizationId,
      permissions: ["dogs.read"],
    }),
  );
  await asUser(t, a.adminId, async (client) => {
    for (const ong of [a, b, a]) {
      await client.mutation(api.users.setActiveOrganization, {
        organizationId: ong.organizationId,
      });
      const encontrado = await client.query(api.dogs.findByMicrochip, {
        microchip: MICROCHIP_ORG_A,
        now: Date.now(),
      });
      expect(encontrado?._id).toBe(ong.extra);
    }
  });
});
