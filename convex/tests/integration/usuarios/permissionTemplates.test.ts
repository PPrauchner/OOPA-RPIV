import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import { insertOrganization } from "../../../lib/organizations";
import schema from "../../../schema";
import { asUser, seedAdmin, seedUser } from "../../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

test("edição valida nome vazio e duplicado na própria ONG", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const client = t.withIdentity({ subject: adminId });
  const input = {
    nome: "Campo",
    descricao: "Equipe",
    permissions: ["dogs.read" as const],
  };
  const templateId = await client.mutation(api.permissionTemplates.create, input);
  await client.mutation(api.permissionTemplates.create, { ...input, nome: "Clínica" });
  for (const nome of ["   ", " CLÍNICA "]) {
    await expect(
      client.mutation(api.permissionTemplates.update, {
        ...input,
        templateId,
        nome,
      }),
    ).rejects.toThrow();
  }
  await client.mutation(api.permissionTemplates.update, {
    ...input,
    templateId,
    nome: " Campo ",
    descricao: "Atualizado",
  });
  expect(await client.query(api.permissionTemplates.get, { templateId })).toMatchObject(
    {
      nome: "Campo",
      descricao: "Atualizado",
    },
  );
});

test("sem templates.manage não é possível ler nem alterar modelos", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "reader@ong.local",
    permissions: ["dogs.read"],
  });
  const input = {
    nome: "Campo",
    descricao: "Equipe",
    permissions: ["dogs.read" as const],
  };
  const admin = t.withIdentity({ subject: adminId });
  const templateId = await admin.mutation(api.permissionTemplates.create, input);
  const reader = t.withIdentity({ subject: readerId });
  await expect(
    reader.query(api.permissionTemplates.get, { templateId }),
  ).rejects.toThrow();
  await expect(
    reader.query(api.permissionTemplates.listForInvite, {}),
  ).rejects.toThrow();
  await expect(
    reader.mutation(api.permissionTemplates.create, input),
  ).rejects.toThrow();
  await expect(
    reader.mutation(api.permissionTemplates.update, { ...input, templateId }),
  ).rejects.toThrow();
  await expect(
    reader.mutation(api.permissionTemplates.duplicate, { templateId }),
  ).rejects.toThrow();
  await expect(
    reader.mutation(api.permissionTemplates.setActive, { templateId, ativo: false }),
  ).rejects.toThrow();
  expect(await admin.query(api.permissionTemplates.get, { templateId })).toMatchObject({
    ...input,
    ativo: true,
  });
});

test("templates exige templates.manage", async () => {
  const t = convexTest(schema, modules);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "leitor@ong.local",
    permissions: ["dogs.read"],
  });

  await expect(
    asUser(t, readerId, async (client) =>
      client.query(api.permissionTemplates.list, {}),
    ),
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

test("convite lista somente modelos ativos da ONG atual", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const ownTemplateId = await asUser(t, adminId, async (client) =>
    client.mutation(api.permissionTemplates.create, {
      nome: "Modelo da OOPA",
      descricao: "Visível no convite",
      permissions: ["dogs.read"],
    }),
  );

  const foreignTemplateId = await t.run(async (ctx) => {
    const organizationId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha-lista-modelos",
    });
    return await ctx.db.insert("permission_templates", {
      organization_id: organizationId,
      nome: "Modelo Vizinho",
      descricao: "Não pode aparecer na OOPA",
      permissions: ["people.read"],
      ativo: true,
      criado_em: Date.now(),
    });
  });

  const templates = await asUser(t, adminId, async (client) =>
    client.query(api.permissionTemplates.listForInvite, {}),
  );

  expect(templates.map((template) => template._id)).toContain(ownTemplateId);
  expect(templates.map((template) => template._id)).not.toContain(foreignTemplateId);
});
