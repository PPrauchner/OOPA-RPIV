import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api, internal } from "../../../_generated/api";
import schema from "../../../schema";
import {
  moduleMapToPermissions,
  SEED_PERMISSION_TEMPLATES,
} from "../../../permissions";
import { insertMembership } from "../../../lib/memberships";
import {
  asUser,
  ensureTestOrganization,
  seedAdmin,
  seedOrganization,
} from "../../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

test("seeds occurrence types, bairros and permission templates", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  const firstRun = await asUser(t, adminId, async (client) =>
    client.mutation(api.seeds.seedAll, {}),
  );
  expect(firstRun).toEqual({
    occurrenceTypes: 16,
    bairros: 48,
    permissionTemplates: 5,
  });

  const secondRun = await asUser(t, adminId, async (client) =>
    client.mutation(api.seeds.seedAll, {}),
  );
  expect(secondRun).toEqual({
    occurrenceTypes: 0,
    bairros: 0,
    permissionTemplates: 0,
  });

  const summary = await asUser(t, adminId, async (client) =>
    client.query(api.seeds.getSeedSummary, {}),
  );
  expect(summary).toMatchObject({
    occurrenceTypeCount: 16,
    bairroCount: 48,
    permissionTemplateCount: 5,
    uiModuleCount: 12,
  });
});

test("syncBairros insere apenas bairros faltantes", async () => {
  const t = convexTest(schema, modules);
  const organizationId = await seedOrganization(t);

  await t.run(async (ctx) => {
    await ctx.db.insert("bairros", {
      organization_id: organizationId,
      nome: "Centro",
      ativo: true,
      criado_em: Date.now(),
    });
  });

  const first = await t.run(
    async (ctx) => (await ctx.db.query("bairros").collect()).length,
  );
  expect(first).toBe(1);

  const result = await t.mutation(internal.seeds.syncBairros, { organizationId });
  expect(result.inserted).toBe(47);

  const again = await t.mutation(internal.seeds.syncBairros, { organizationId });
  expect(again.inserted).toBe(0);

  const total = await t.run(
    async (ctx) => (await ctx.db.query("bairros").collect()).length,
  );
  expect(total).toBe(48);
});

test("seedAll exige templates.manage", async () => {
  const t = convexTest(schema, modules);

  await expect(t.mutation(api.seeds.seedAll, {})).rejects.toThrow();
});

test("permission templates round-trip through module maps", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await asUser(t, adminId, async (client) => client.mutation(api.seeds.seedAll, {}));

  const templateMaps = await asUser(t, adminId, async (client) =>
    client.query(api.seeds.getPermissionTemplateMaps, {}),
  );
  const admin = templateMaps.find((template) => template.nome === "Administrador ONG");

  expect(admin?.moduleMap).toMatchObject({
    dogs: "manage",
    people: "manage",
    occurrences: "manage",
    team: "manage",
    settings: "manage",
    system: "manage",
    public_reports: "manage",
    rescues: "manage",
    castration: "manage",
    organization: "manage",
  });

  for (const template of SEED_PERMISSION_TEMPLATES) {
    const permissions = moduleMapToPermissions(template.moduleMap);
    expect(permissions.length).toBeGreaterThan(0);
  }
});

test("schema indexes support lookups used by the domain", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await asUser(t, adminId, async (client) => client.mutation(api.seeds.seedAll, {}));

  const now = Date.now();
  const bairroId = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    const bairro = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId).eq("nome", "Centro"),
      )
      .unique();
    if (!bairro) {
      throw new Error("Bairro Centro nao encontrado");
    }

    const seedUserId = await ctx.db.insert("users", {
      nome: "Admin Seed",
      name: "Admin Seed",
      email: "seed-admin@ong.local",
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: now,
    });

    await insertMembership(ctx, {
      user_id: seedUserId,
      organization_id: organizationId,
      permissions: moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap),
    });

    const personId = await ctx.db.insert("people", {
      organization_id: organizationId,
      nome_completo: "Tutor Seed",
      cpf: "52998224725",
      bairro_id: bairro._id,
      criado_em: now,
      criado_por: adminId,
    });

    const dogId = await ctx.db.insert("dogs", {
      organization_id: organizationId,
      microchip: "123456789012345",
      nome: "Seed Dog",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong",
      pessoa_atual_id: personId,
      criado_em: now,
      criado_por: adminId,
    });

    const occurrenceType = await ctx.db.query("occurrence_types").first();
    if (!occurrenceType) {
      throw new Error("Tipo de ocorrencia nao encontrado");
    }

    await ctx.db.insert("occurrences", {
      organization_id: organizationId,
      dog_id: dogId,
      pessoa_id: personId,
      atribuivel_a_pessoa: false,
      occurrence_type_id: occurrenceType._id,
      gravidade: "baixa",
      data_ocorrencia: now,
      bairro_id: bairro._id,
      descricao: "Consulta inicial",
      registrado_por: seedUserId,
      criado_em: now,
    });

    return bairro._id;
  });

  const summary = await asUser(t, adminId, async (client) =>
    client.query(api.seeds.getSeedSummary, {}),
  );
  expect(summary.occurrenceTypeCount).toBe(16);
  expect(bairroId).toBeDefined();
});

test("provisionNewOrganization popula ocorrências e templates deixando bairros vazios", async () => {
  const t = convexTest(schema, modules);
  const organizationId = await seedOrganization(t);

  const result = await t.mutation(internal.seeds.provisionOrganization, {
    organizationId,
  });
  expect(result).toEqual({
    occurrenceTypes: 16,
    permissionTemplates: 5,
  });

  // Re-execução é idempotente
  const secondRun = await t.mutation(internal.seeds.provisionOrganization, {
    organizationId,
  });
  expect(secondRun).toEqual({
    occurrenceTypes: 0,
    permissionTemplates: 0,
  });

  // Confirma que nenhum bairro foi inserido pelo provisionamento
  const bairrosCount = await t.run(async (ctx) => {
    return (
      await ctx.db
        .query("bairros")
        .withIndex("by_organization_and_nome", (q) =>
          q.eq("organization_id", organizationId),
        )
        .collect()
    ).length;
  });
  expect(bairrosCount).toBe(0);
});
