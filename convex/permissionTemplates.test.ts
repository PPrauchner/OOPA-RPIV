/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "./_generated/api";
import schema from "./schema";
import { asUser, seedAdmin, seedUser } from "./testHelpers";

const modules = import.meta.glob("./**/*.ts");

test("templates exige templates.manage", async () => {
  const t = convexTest(schema, modules);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "leitor@ong.local",
    permissions: ["dogs.read"],
  });

  await expect(
    asUser(t, readerId, async (client) => client.query(api.permissionTemplates.list, {})),
  ).rejects.toThrow();
});

test("admin pode criar e duplicar template", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  const templateId = await asUser(t, adminId, async (client) => {
    return await client.mutation(api.permissionTemplates.create, {
      nome: "Template Teste",
      descricao: "Perfil temporario",
      permissions: ["dogs.read", "people.read"],
    });
  });

  const duplicatedId = await asUser(t, adminId, async (client) => {
    return await client.mutation(api.permissionTemplates.duplicate, {
      templateId,
    });
  });

  const templates = await asUser(t, adminId, async (client) =>
    client.query(api.permissionTemplates.list, {}),
  );

  expect(templates.some((item) => item._id === templateId)).toBe(true);
  expect(templates.some((item) => item._id === duplicatedId)).toBe(true);
});
