/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import schema from "../schema";
import {
  insertMembership,
  listActiveMemberships,
  resolveMembershipPermissions,
} from "./memberships";
import { insertOrganization } from "./organizations";

const modules = import.meta.glob("../**/*.ts");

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
