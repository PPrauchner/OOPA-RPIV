/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import schema from "../schema";
import { ensureOrganization } from "../testHelpers";
import { wrapOrgDatabaseReader, wrapOrgDatabaseWriter } from "./rowLevelSecurity";

const modules = import.meta.glob("../**/*.ts");

test("db.get de outra ONG volta null; da propria ONG volta o documento", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const orgAId = await ensureOrganization(ctx, {
      slug: "rls-org-a",
      nome: "ONG A",
      cidade: "Bagé",
    });
    const orgBId = await ensureOrganization(ctx, {
      slug: "rls-org-b",
      nome: "ONG B",
      cidade: "Pelotas",
    });
    const dogId = await ctx.db.insert("dogs", {
      organization_id: orgAId,
      nome: "Rex",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });

    const readerA = wrapOrgDatabaseReader(orgAId, ctx.db);
    const readerB = wrapOrgDatabaseReader(orgBId, ctx.db);

    await expect(readerA.get("dogs", dogId)).resolves.toMatchObject({ _id: dogId });
    await expect(readerB.get("dogs", dogId)).resolves.toBeNull();
  });
});

test("db.query filtra documentos de outra ONG mesmo sem indice por organizacao", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const orgAId = await ensureOrganization(ctx, {
      slug: "rls-org-a",
      nome: "ONG A",
      cidade: "Bagé",
    });
    const orgBId = await ensureOrganization(ctx, {
      slug: "rls-org-b",
      nome: "ONG B",
      cidade: "Pelotas",
    });
    await ctx.db.insert("dogs", {
      organization_id: orgAId,
      nome: "Rex",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });

    const readerB = wrapOrgDatabaseReader(orgBId, ctx.db);
    const allDogsVisibleToB = await readerB.query("dogs").collect();
    expect(allDogsVisibleToB).toHaveLength(0);
  });
});

test("db.patch/db.delete de outra ONG lancam, nunca aplicam a escrita", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const orgAId = await ensureOrganization(ctx, {
      slug: "rls-org-a",
      nome: "ONG A",
      cidade: "Bagé",
    });
    const orgBId = await ensureOrganization(ctx, {
      slug: "rls-org-b",
      nome: "ONG B",
      cidade: "Pelotas",
    });
    const dogId = await ctx.db.insert("dogs", {
      organization_id: orgAId,
      nome: "Rex",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });

    const writerB = wrapOrgDatabaseWriter(orgBId, ctx.db);
    await expect(writerB.patch(dogId, { nome: "Sequestrado" })).rejects.toThrow();
    await expect(writerB.delete(dogId)).rejects.toThrow();

    const stillThere = await ctx.db.get(dogId);
    expect(stillThere?.nome).toBe("Rex");
  });
});

test("db.insert recusa gravar um documento fora da ONG do contexto", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const orgAId = await ensureOrganization(ctx, {
      slug: "rls-org-a",
      nome: "ONG A",
      cidade: "Bagé",
    });
    const orgBId = await ensureOrganization(ctx, {
      slug: "rls-org-b",
      nome: "ONG B",
      cidade: "Pelotas",
    });

    const writerB = wrapOrgDatabaseWriter(orgBId, ctx.db);
    await expect(
      writerB.insert("dogs", {
        organization_id: orgAId,
        nome: "Intruso",
        sexo: "macho",
        porte: "medio",
        castrado: true,
        vacinas_em_dia: true,
        status_atual: "na_ong",
        criado_em: Date.now(),
      }),
    ).rejects.toThrow();
  });
});

test("organizations so e legivel pela propria ONG, mesmo por _id", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const orgAId = await ensureOrganization(ctx, {
      slug: "rls-org-a",
      nome: "ONG A",
      cidade: "Bagé",
    });
    const orgBId = await ensureOrganization(ctx, {
      slug: "rls-org-b",
      nome: "ONG B",
      cidade: "Pelotas",
    });

    const readerB = wrapOrgDatabaseReader(orgBId, ctx.db);
    await expect(readerB.get("organizations", orgBId)).resolves.toMatchObject({
      _id: orgBId,
    });
    await expect(readerB.get("organizations", orgAId)).resolves.toBeNull();
  });
});

/**
 * Issue #72: a regra de `organizations` declarava so leitura, e o comentario do
 * writer afirmava que a escrita estava coberta. Sem `modify`/`insert`, a
 * politica padrao ("allow") deixaria uma `orgMutation` alterar outra ONG ou
 * criar uma nova.
 */
test("organizations: a ONG so altera a si mesma e nunca cria outra pelo builder", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const orgAId = await ensureOrganization(ctx, {
      slug: "rls-org-a",
      nome: "ONG A",
      cidade: "Bagé",
    });
    const orgBId = await ensureOrganization(ctx, {
      slug: "rls-org-b",
      nome: "ONG B",
      cidade: "Pelotas",
    });

    const writerB = wrapOrgDatabaseWriter(orgBId, ctx.db);

    // Controle positivo: a propria ONG continua alteravel.
    await writerB.patch(orgBId, { nome: "ONG B renomeada" });
    expect((await ctx.db.get(orgBId))?.nome).toBe("ONG B renomeada");

    await expect(writerB.patch(orgAId, { nome: "Sequestrada" })).rejects.toThrow();
    expect((await ctx.db.get(orgAId))?.nome).toBe("ONG A");

    await expect(
      writerB.insert("organizations", {
        nome: "ONG Clandestina",
        cidade: "Uruguaiana",
        slug: "rls-org-clandestina",
        situacao: "ativa",
        criado_em: Date.now(),
      }),
    ).rejects.toThrow();
  });
});
