import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import schema from "../../../schema";
import { insertOrganization, patchOrganization } from "../../../lib/organizations";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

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

const VALID_CNPJ = "11444777000161";
const FORMATTED_CNPJ = "11.444.777/0001-61";

test("grava CNPJ normalizado quando fornecido", async () => {
  const t = convexTest(schema, modules);

  const organization = await t.run(async (ctx) => {
    const id = await insertOrganization(ctx, {
      ...BASE_ORG,
      cnpj: FORMATTED_CNPJ,
    });
    return await ctx.db.get("organizations", id);
  });

  expect(organization?.cnpj).toBe(VALID_CNPJ);
});

test("CNPJ duplicado e recusado", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.run(async (ctx) => {
      await insertOrganization(ctx, { ...BASE_ORG, slug: "ong-um", cnpj: VALID_CNPJ });
      await insertOrganization(ctx, {
        ...BASE_ORG,
        slug: "ong-dois",
        cnpj: FORMATTED_CNPJ,
      });
    }),
  ).rejects.toThrow(/CNPJ/i);
});

test("CNPJ invalido e recusado", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.run(async (ctx) => {
      await insertOrganization(ctx, { ...BASE_ORG, cnpj: "11111111111111" });
    }),
  ).rejects.toThrow(/CNPJ/i);
});
