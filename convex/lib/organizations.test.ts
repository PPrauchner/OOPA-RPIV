/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import schema from "../schema";
import {
  insertOrganization,
  patchOrganization,
  type OrganizationPatch,
} from "./organizations";

const modules = import.meta.glob("../**/*.ts");

const BASE_ORG = {
  nome: "ONG OOPA",
  cidade: "Bage",
  slug: "oopa",
};

test("organizacao nasce ativa e guarda o slug normalizado", async () => {
  const t = convexTest(schema, modules);

  const organization = await t.run(async (ctx) => {
    const id = await insertOrganization(ctx, { ...BASE_ORG, slug: "  OOPA  " });
    return await ctx.db.get("organizations", id);
  });

  expect(organization?.slug).toBe("oopa");
  expect(organization?.situacao).toBe("ativa");
});

test("slug duplicado e recusado", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.run(async (ctx) => {
      await insertOrganization(ctx, BASE_ORG);
      await insertOrganization(ctx, { ...BASE_ORG, nome: "Outra ONG" });
    }),
  ).rejects.toThrow(/slug/i);
});

test("slug invalido e recusado antes de gravar", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.run(async (ctx) => {
      await insertOrganization(ctx, { ...BASE_ORG, slug: "ONG OOPA!" });
    }),
  ).rejects.toThrow(/slug/i);
});

test("suspender a ONG nao mexe no slug", async () => {
  const t = convexTest(schema, modules);

  const organization = await t.run(async (ctx) => {
    const id = await insertOrganization(ctx, BASE_ORG);
    await patchOrganization(ctx, id, { situacao: "suspensa" });
    return await ctx.db.get("organizations", id);
  });

  expect(organization?.situacao).toBe("suspensa");
  expect(organization?.slug).toBe("oopa");
});

test("alterar o slug de uma ONG existente e recusado", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.run(async (ctx) => {
      const id = await insertOrganization(ctx, BASE_ORG);
      // O tipo `OrganizationPatch` nao tem `slug`; a asercao simula um chamador
      // que escapou do compilador, para provar a guarda de runtime.
      await patchOrganization(ctx, id, { slug: "outra" } as OrganizationPatch);
    }),
  ).rejects.toThrow(/slug/i);
});
