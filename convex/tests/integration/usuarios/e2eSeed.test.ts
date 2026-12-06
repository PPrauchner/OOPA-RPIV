import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, internal } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import { E2E_ACCOUNT_EMAIL, E2E_ORGANIZATIONS } from "../../../e2eAccount";
import schema from "../../../schema";
import { asUser, ensureOrganization } from "../../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const PASSWORD = "senha-da-execucao-1";

async function e2eAccountId(t: ReturnType<typeof convexTest>): Promise<Id<"users">> {
  const userId = await t.query(internal.bootstrap.getUserByEmail, {
    email: E2E_ACCOUNT_EMAIL,
  });
  expect(userId).not.toBeNull();
  return userId!;
}

async function insertDog(
  t: ReturnType<typeof convexTest>,
  organizationId: Id<"organizations">,
  nome: string,
) {
  await t.run(async (ctx) => {
    await ctx.db.insert("dogs", {
      organization_id: organizationId,
      nome,
      sexo: "macho",
      porte: "medio",
      castrado: false,
      vacinas_em_dia: false,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });
  });
}

describe("seed do Playwright (issue #74)", () => {
  beforeEach(() => {
    vi.stubEnv("E2E_SEED_ENABLED", "true");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("não roda em deployment sem o seed ligado", async () => {
    vi.stubEnv("E2E_SEED_ENABLED", undefined);
    const t = convexTest(schema, modules);
    const alvo = await t.run(async (ctx) =>
      ensureOrganization(ctx, {
        slug: E2E_ORGANIZATIONS[0].slug,
        nome: "ONG com slug de e2e",
        cidade: "Bagé",
      }),
    );
    await insertDog(t, alvo, "Caramelo de verdade");

    await expect(
      t.action(internal.e2eSeed.reset, { password: PASSWORD }),
    ).rejects.toThrow("E2E_SEED_ENABLED");

    expect(
      await t.query(internal.bootstrap.getUserByEmail, { email: E2E_ACCOUNT_EMAIL }),
    ).toBeNull();
    await t.run(async (ctx) => {
      const dogs = await ctx.db
        .query("dogs")
        .withIndex("by_organization", (q) => q.eq("organization_id", alvo))
        .collect();
      expect(dogs.map((dog) => dog.nome)).toEqual(["Caramelo de verdade"]);
    });
  });

  it("entrega uma conta com vínculo efetivo nas duas ONGs de e2e", async () => {
    const t = convexTest(schema, modules);

    await t.action(internal.e2eSeed.reset, { password: PASSWORD });

    const userId = await e2eAccountId(t);
    await asUser(t, userId, async (client) => {
      const organizations = await client.query(api.users.myOrganizations, {});
      expect(organizations.map((organization) => organization.nome).sort()).toEqual(
        E2E_ORGANIZATIONS.map((organization) => organization.nome).sort(),
      );
    });
  });

  it("cada ONG nasce com o seu cão marcador, e só ele", async () => {
    const t = convexTest(schema, modules);

    await t.action(internal.e2eSeed.reset, { password: PASSWORD });

    const userId = await e2eAccountId(t);
    const [primeira, segunda] = E2E_ORGANIZATIONS;
    await asUser(t, userId, async (client) => {
      const organizations = await client.query(api.users.myOrganizations, {});
      for (const esperada of [primeira, segunda]) {
        const organization = organizations.find((item) => item.slug === esperada.slug);
        await client.mutation(api.users.setActiveOrganization, {
          organizationId: organization!._id,
        });
        const result = await client.query(api.dogs.list, {
          paginationOpts: { numItems: 50, cursor: null },
          now: Date.now(),
        });
        expect(result.page.map((dog) => dog.nome)).toEqual([esperada.dogName]);
      }
    });
  });

  it("rodar de novo devolve a base ao estado conhecido", async () => {
    const t = convexTest(schema, modules);
    await t.action(internal.e2eSeed.reset, { password: PASSWORD });

    // Resíduo de uma execução anterior: cão a mais e a ONG ativa trocada.
    const userId = await e2eAccountId(t);
    const segunda = await t.run(async (ctx) =>
      ensureOrganization(ctx, { ...E2E_ORGANIZATIONS[1], cidade: "Bagé" }),
    );
    await insertDog(t, segunda, "Resíduo");
    await asUser(t, userId, async (client) => {
      await client.mutation(api.users.setActiveOrganization, {
        organizationId: segunda,
      });
    });

    await t.action(internal.e2eSeed.reset, { password: PASSWORD });

    await asUser(t, userId, async (client) => {
      const active = await client.query(api.users.activeOrganization, {});
      expect(active?.slug).toBe(E2E_ORGANIZATIONS[0].slug);
    });
    await t.run(async (ctx) => {
      const users = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", E2E_ACCOUNT_EMAIL))
        .collect();
      expect(users).toHaveLength(1);
      const dogs = await ctx.db
        .query("dogs")
        .withIndex("by_organization", (q) => q.eq("organization_id", segunda))
        .collect();
      expect(dogs.map((dog) => dog.nome)).toEqual([E2E_ORGANIZATIONS[1].dogName]);
    });
  });

  it("não toca em dado de ONG fora do e2e", async () => {
    const t = convexTest(schema, modules);
    const outra = await t.run(async (ctx) =>
      ensureOrganization(ctx, { slug: "oopa", nome: "ONG OOPA", cidade: "Bagé" }),
    );
    await insertDog(t, outra, "Caramelo de verdade");

    await t.action(internal.e2eSeed.reset, { password: PASSWORD });
    await t.action(internal.e2eSeed.reset, { password: PASSWORD });

    await t.run(async (ctx) => {
      const dogs = await ctx.db
        .query("dogs")
        .withIndex("by_organization", (q) => q.eq("organization_id", outra))
        .collect();
      expect(dogs.map((dog) => dog.nome)).toEqual(["Caramelo de verdade"]);
    });
  });

  it("recusa senha curta, que o login recusaria depois", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.action(internal.e2eSeed.reset, { password: "curta" }),
    ).rejects.toThrow();
  });
});
