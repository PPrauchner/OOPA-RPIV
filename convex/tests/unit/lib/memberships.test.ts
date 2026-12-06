import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import type { MutationCtx } from "../../../_generated/server";
import schema from "../../../schema";
import {
  insertMembership,
  listActiveMemberships,
  listOrganizationMembers,
  resolveMembershipPermissions,
} from "../../../lib/memberships";
import { insertOrganization } from "../../../lib/organizations";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

async function seedAccount(ctx: MutationCtx, email: string): Promise<Id<"users">> {
  return await ctx.db.insert("users", {
    nome: "Bruno Agente",
    name: "Bruno Agente",
    email,
    organizacao: "Prefeitura",
    ativo: true,
    criado_em: Date.now(),
  });
}

test("a mesma conta tem permissoes diferentes em cada ONG", async () => {
  const t = convexTest(schema, modules);

  const { userId, ongA, ongB } = await t.run(async (ctx) => {
    const userId = await seedAccount(ctx, "agente@prefeitura.local");
    const ongA = await insertOrganization(ctx, {
      nome: "ONG A",
      cidade: "Bage",
      slug: "ong-a",
    });
    const ongB = await insertOrganization(ctx, {
      nome: "ONG B",
      cidade: "Pelotas",
      slug: "ong-b",
    });

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: ongA,
      permissions: ["dogs.read", "dogs.edit"],
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: ongB,
      permissions: ["dogs.read"],
    });

    return { userId, ongA, ongB };
  });

  const [naOngA, naOngB] = await t.run(async (ctx) => [
    await resolveMembershipPermissions(ctx, userId, ongA),
    await resolveMembershipPermissions(ctx, userId, ongB),
  ]);

  expect(naOngA).toEqual(["dogs.read", "dogs.edit"]);
  expect(naOngB).toEqual(["dogs.read"]);
});

test("vinculo pendente ou inativo nao concede permissao", async () => {
  const t = convexTest(schema, modules);

  const permissions = await t.run(async (ctx) => {
    const userId = await seedAccount(ctx, "pendente@ong.local");
    const pendente = await insertOrganization(ctx, {
      nome: "ONG Pendente",
      cidade: "Bage",
      slug: "ong-pendente",
    });
    const inativa = await insertOrganization(ctx, {
      nome: "ONG Inativa",
      cidade: "Bage",
      slug: "ong-inativa",
    });

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: pendente,
      permissions: ["dogs.read"],
      aceite: "pendente",
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: inativa,
      permissions: ["dogs.read"],
      ativo: false,
    });

    return {
      pendente: await resolveMembershipPermissions(ctx, userId, pendente),
      inativa: await resolveMembershipPermissions(ctx, userId, inativa),
      vinculosAtivos: (await listActiveMemberships(ctx, userId)).length,
    };
  });

  expect(permissions.pendente).toEqual([]);
  expect(permissions.inativa).toEqual([]);
  expect(permissions.vinculosAtivos).toBe(0);
});

test("listOrganizationMembers traz as permissoes do vinculo e respeita o teto", async () => {
  const t = convexTest(schema, modules);

  const organizationId = await t.run(async (ctx) => {
    const organizationId = await insertOrganization(ctx, {
      nome: "ONG OOPA",
      cidade: "Bage",
      slug: "oopa",
    });

    for (let indice = 0; indice < 5; indice += 1) {
      const userId = await seedAccount(ctx, `conta${indice}@ong.local`);
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: organizationId,
        permissions: ["dogs.read"],
      });
    }

    // Vinculo pendente nao entra: a pessoa ainda nao aceitou.
    const pendenteId = await seedAccount(ctx, "pendente@ong.local");
    await insertMembership(ctx, {
      user_id: pendenteId,
      organization_id: organizationId,
      permissions: ["dogs.edit"],
      aceite: "pendente",
    });

    return organizationId;
  });

  const todos = await t.run(
    async (ctx) => await listOrganizationMembers(ctx, organizationId),
  );
  expect(todos).toHaveLength(5);
  expect(todos.every((member) => member.permissions.includes("dogs.read"))).toBe(true);

  const limitados = await t.run(
    async (ctx) => await listOrganizationMembers(ctx, organizationId, 2),
  );
  expect(limitados).toHaveLength(2);
});
