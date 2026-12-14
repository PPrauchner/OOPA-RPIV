/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { api, internal } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import { DEV_ORGANIZATIONS, DEV_PARTNER } from "../../../devSeeds";
import schema from "../../../schema";
import { asUser, type AuthenticatedTestClient } from "../../support/testHelpers";

const modules = import.meta.glob([
  "../../../**/*.ts",
  "!../../../tests/**/*.test.ts",
]);

const PASSWORD = "senha-de-dev-1";

async function userIdByEmail(
  t: ReturnType<typeof convexTest>,
  email: string,
): Promise<Id<"users">> {
  const userId = await t.query(internal.bootstrap.getUserByEmail, { email });
  expect(userId).not.toBeNull();
  return userId!;
}

/** Entra em cada ONG do seed, na ordem de `DEV_ORGANIZATIONS`. */
async function inEachOrganization<T>(
  client: AuthenticatedTestClient,
  run: () => Promise<T>,
): Promise<T[]> {
  const organizations = await client.query(api.users.myOrganizations, {});
  const results: T[] = [];
  for (const seed of DEV_ORGANIZATIONS) {
    const organization = organizations.find((item) => item.slug === seed.slug);
    expect(organization).toBeDefined();
    await client.mutation(api.users.setActiveOrganization, {
      organizationId: organization!._id,
    });
    results.push(await run());
  }
  return results;
}

describe("seed de desenvolvimento com duas ONGs (issue #19)", () => {
  it("o parceiro externo tem vínculo nas duas ONGs", async () => {
    const t = convexTest(schema, modules);

    await t.action(internal.devSeeds.seed, { password: PASSWORD });

    const partnerId = await userIdByEmail(t, DEV_PARTNER.email);
    await asUser(t, partnerId, async (client) => {
      const organizations = await client.query(api.users.myOrganizations, {});
      expect(organizations.map((organization) => organization.slug).sort()).toEqual(
        DEV_ORGANIZATIONS.map((organization) => organization.slug).sort(),
      );
    });
  });

  it("o parceiro externo tem permissões diferentes em cada ONG", async () => {
    const t = convexTest(schema, modules);

    await t.action(internal.devSeeds.seed, { password: PASSWORD });

    const partnerId = await userIdByEmail(t, DEV_PARTNER.email);
    await asUser(t, partnerId, async (client) => {
      const [primeira, segunda] = await inEachOrganization(client, async () => {
        const me = await client.query(api.users.me, {});
        return [...me!.permissions].sort();
      });
      expect(primeira.length).toBeGreaterThan(0);
      expect(segunda.length).toBeGreaterThan(0);
      expect(primeira).not.toEqual(segunda);
    });
  });

  it("cada ONG tem equipe e dado de domínio próprios", async () => {
    const t = convexTest(schema, modules);

    await t.action(internal.devSeeds.seed, { password: PASSWORD });

    const page = { numItems: 100, cursor: null };
    const porOng = [];
    for (const seed of DEV_ORGANIZATIONS) {
      const adminId = await userIdByEmail(t, seed.admin.email);
      porOng.push(
        await asUser(t, adminId, async (client) => {
          const organizations = await client.query(api.users.myOrganizations, {});
          expect(organizations.map((organization) => organization.slug)).toEqual([
            seed.slug,
          ]);
          const dogs = await client.query(api.dogs.list, {
            paginationOpts: page,
            now: Date.now(),
          });
          const people = await client.query(api.people.list, { paginationOpts: page });
          const occurrences = await client.query(api.occurrences.listAll, {
            paginationOpts: page,
          });
          expect(dogs.page.length).toBeGreaterThan(0);
          expect(people.page.length).toBeGreaterThan(0);
          expect(occurrences.page.length).toBeGreaterThan(0);
          return {
            dogs: dogs.page.map((dog) => dog.nome),
            people: people.page.map((person) => person.nome_completo),
          };
        }),
      );
    }

    const [primeira, segunda] = porOng;
    expect(primeira.dogs.filter((nome) => segunda.dogs.includes(nome))).toEqual([]);
    expect(primeira.people.filter((nome) => segunda.people.includes(nome))).toEqual([]);
  });

  it("cada ONG tem os próprios bairros, tipos de ocorrência e modelos de permissão", async () => {
    const t = convexTest(schema, modules);

    await t.action(internal.devSeeds.seed, { password: PASSWORD });

    const [primeira, segunda] = DEV_ORGANIZATIONS;
    for (const [seed, outra] of [
      [primeira, segunda],
      [segunda, primeira],
    ] as const) {
      const adminId = await userIdByEmail(t, seed.admin.email);
      await asUser(t, adminId, async (client) => {
        const bairros = await client.query(api.bairros.list, {});
        expect(bairros.map((bairro) => bairro.nome).sort()).toEqual(
          [...seed.bairros].sort(),
        );

        const types = (await client.query(api.occurrenceTypes.list, {})).map(
          (type) => type.nome,
        );
        expect(types).toContain(seed.occurrenceType.nome);
        expect(types).not.toContain(outra.occurrenceType.nome);

        const templates = (await client.query(api.permissionTemplates.list, {})).map(
          (template) => template.nome,
        );
        expect(templates).toContain(seed.permissionTemplate.nome);
        expect(templates).not.toContain(outra.permissionTemplate.nome);
      });
    }
  });

  it("rodar de novo não duplica nada", async () => {
    const t = convexTest(schema, modules);
    const contar = () =>
      t.run(async (ctx) => ({
        organizations: (await ctx.db.query("organizations").collect()).length,
        users: (await ctx.db.query("users").collect()).length,
        memberships: (await ctx.db.query("memberships").collect()).length,
        dogs: (await ctx.db.query("dogs").collect()).length,
        people: (await ctx.db.query("people").collect()).length,
        occurrences: (await ctx.db.query("occurrences").collect()).length,
        bairros: (await ctx.db.query("bairros").collect()).length,
        occurrenceTypes: (await ctx.db.query("occurrence_types").collect()).length,
        permissionTemplates: (await ctx.db.query("permission_templates").collect())
          .length,
        authAccounts: (await ctx.db.query("authAccounts").collect()).length,
      }));

    await t.action(internal.devSeeds.seed, { password: PASSWORD });
    const primeira = await contar();
    await t.action(internal.devSeeds.seed, { password: PASSWORD });

    expect(await contar()).toEqual(primeira);
  });

  it("recusa senha curta, que o login recusaria depois", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.action(internal.devSeeds.seed, { password: "curta" }),
    ).rejects.toThrow("BOOTSTRAP_ADMIN_PASSWORD");
  });
});
