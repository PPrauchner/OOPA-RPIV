/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "./_generated/api";
import { asUser, seedAdmin, seedPlatformAdmin } from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const VALID_CNPJ = "11444777000161";
const FORMATTED_CNPJ = "11.444.777/0001-61";

test("administrador da plataforma lista organizações cadastradas", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Cadastra uma organização
  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "ONG Esperança Animal",
      cidade: "Porto Alegre",
      slug: "esperanca-animal",
      cnpj: FORMATTED_CNPJ,
    });
  });

  // Lista organizações
  const orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });

  expect(orgs.length).toBe(1);
  expect(orgs[0].nome).toBe("ONG Esperança Animal");
  expect(orgs[0].slug).toBe("esperanca-animal");
  expect(orgs[0].cidade).toBe("Porto Alegre");
  expect(orgs[0].cnpj).toBe(VALID_CNPJ);
  expect(orgs[0].situacao).toBe("ativa");
});

test("usuário comum de ONG não acessa o console e recebe forbidden (nunca lista vazia)", async () => {
  const t = convexTest(schema, modules);
  const ongAdminId = await seedAdmin(t);

  // Usuário de ONG tenta listar
  await expect(
    asUser(t, ongAdminId, async (client) => {
      await client.query(api.platform.listOrganizations, {});
    }),
  ).rejects.toThrow(/administradores da plataforma/i);

  // Usuário de ONG tenta cadastrar
  await expect(
    asUser(t, ongAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "Outra ONG",
        cidade: "Pelotas",
        slug: "outra-ong",
      });
    }),
  ).rejects.toThrow(/administradores da plataforma/i);
});

test("usuário não autenticado recebe erro ao tentar acessar o console", async () => {
  const t = convexTest(schema, modules);

  await expect(t.query(api.platform.listOrganizations, {})).rejects.toThrow(
    /login/i,
  );
});

test("cadastro recusa slug duplicado com erro de conflito", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "ONG Original",
      cidade: "Bagé",
      slug: "ong-teste",
    });
  });

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG Clonada",
        cidade: "Caxias",
        slug: "ong-teste",
      });
    }),
  ).rejects.toThrow(/slug/i);
});

test("cadastro recusa CNPJ duplicado com erro de conflito", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "Primeira ONG",
      cidade: "Bagé",
      slug: "primeira-ong",
      cnpj: VALID_CNPJ,
    });
  });

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "Segunda ONG",
        cidade: "Caxias",
        slug: "segunda-ong",
        cnpj: FORMATTED_CNPJ,
      });
    }),
  ).rejects.toThrow(/CNPJ/i);
});

test("cadastro recusa slug inválido", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG Inválida",
        cidade: "Bagé",
        slug: "Slug com espaços!",
      });
    }),
  ).rejects.toThrow(/slug/i);
});

test("cadastro recusa CNPJ inválido", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG Inválida",
        cidade: "Bagé",
        slug: "ong-valida",
        cnpj: "00000000000000",
      });
    }),
  ).rejects.toThrow(/CNPJ/i);
});

test("administrador da plataforma não possui vínculo e não consegue acessar dados de domínio da ONG", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Tenta acessar dados de domínio (ex: listagem de animais da ONG)
  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.query(api.dogs.list, {
        now: Date.now(),
        paginationOpts: { numItems: 10, cursor: null },
      });
    }),
  ).rejects.toThrow();
});
