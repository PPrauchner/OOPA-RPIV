/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { assertIsolationContract, type Probe } from "./isolationContract";
import { insertMembership } from "./lib/memberships";
import { insertNotification } from "./lib/notifications";
import { asUser, seedTwoOrganizations, type ConvexTestClient } from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

/**
 * Notificações por ONG (issue #50). A listagem e a leitura passam pelo
 * contrato de isolamento; o que o contrato não alcança — uma mesma conta com
 * dois vínculos, trocando de ONG ativa — é afirmado à parte, porque é o caso
 * que a tabela `notifications` ganhou `organization_id` para resolver.
 */

type NotificationTarget = { notificationId: Id<"notifications"> };

async function populate(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<NotificationTarget> {
  const notificationId = await insertNotification(ctx, {
    organizationId,
    userId: adminId,
    tipo: "system",
    titulo: "Aviso de teste",
    mensagem: "Notificação de teste da ONG.",
  });
  return { notificationId };
}

/** Id validamente formatado que nunca existiu em ONG nenhuma. */
async function missingTarget(
  t: ConvexTestClient,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<NotificationTarget> {
  return await t.run(async (ctx) => {
    const target = await populate(ctx, organizationId, adminId);
    await ctx.db.delete(target.notificationId);
    return target;
  });
}

const firstPage = { numItems: 50, cursor: null };

const pageIds = (result: unknown) =>
  (result as { page: { _id: string }[] }).page.map((item) => item._id);

test("notifications respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t, populate);
  const missing = await missingTarget(t, a.organizationId, a.adminId);

  const probes: Probe<NotificationTarget>[] = [
    {
      name: "notifications.listMine",
      form: "does-not-list",
      call: (client) =>
        client.query(api.notifications.listMine, { paginationOpts: firstPage }),
      resultIds: pageIds,
    },
    {
      name: "notifications.listMine (não lidas)",
      form: "does-not-list",
      call: (client) =>
        client.query(api.notifications.listMine, {
          paginationOpts: firstPage,
          readFilter: "unread",
        }),
      resultIds: pageIds,
    },
    {
      name: "notifications.markRead",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.notifications.markRead, {
          notificationId: target.notificationId,
        }),
    },
  ];

  await assertIsolationContract(t, {
    domain: "notifications",
    actor: a.adminId,
    ownTarget: a.extra,
    otherOrgTarget: b.extra,
    missingTarget: missing,
    targetId: (target) => target.notificationId,
    probes,
    targetState: () =>
      t.run(async (ctx) => ({
        notification: await ctx.db.get(b.extra.notificationId),
        notificationsOfB: (await ctx.db.query("notifications").collect()).filter(
          (notification) => notification.organization_id === b.organizationId,
        ).length,
      })),
  });
});

/** Conta com vínculo nas duas ONGs, com uma notificação em cada. */
async function seedDualMember(t: ConvexTestClient) {
  const { a, b } = await seedTwoOrganizations(t);
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      nome: "Gestora Dupla",
      name: "Gestora Dupla",
      email: "gestora-dupla@ong.local",
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: Date.now(),
    });
    for (const organizationId of [a.organizationId, b.organizationId]) {
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: organizationId,
        permissions: ["dogs.read"],
      });
    }
    const inA = await insertNotification(ctx, {
      organizationId: a.organizationId,
      userId,
      tipo: "system",
      titulo: "Aviso da ONG A",
      mensagem: "Só a ONG A deve mostrar isto.",
    });
    const inB = await insertNotification(ctx, {
      organizationId: b.organizationId,
      userId,
      tipo: "system",
      titulo: "Aviso da ONG B",
      mensagem: "Só a ONG B deve mostrar isto.",
    });
    return {
      userId,
      organizationAId: a.organizationId,
      organizationBId: b.organizationId,
      inA,
      inB,
    };
  });
}

test("conta com dois vínculos vê listas distintas e trocar de ONG troca a lista", async () => {
  const t = convexTest(schema, modules);
  const m = await seedDualMember(t);

  await asUser(t, m.userId, async (client) => {
    await client.mutation(api.users.setActiveOrganization, {
      organizationId: m.organizationAId,
    });
    const inA = await client.query(api.notifications.listMine, {
      paginationOpts: firstPage,
    });
    expect(pageIds(inA)).toEqual([m.inA]);
    expect(await client.query(api.notifications.unreadCount, {})).toBe(1);

    await client.mutation(api.users.setActiveOrganization, {
      organizationId: m.organizationBId,
    });
    const inB = await client.query(api.notifications.listMine, {
      paginationOpts: firstPage,
    });
    // Sem resquício da ONG anterior: nem na lista, nem no contador.
    expect(pageIds(inB)).toEqual([m.inB]);
    expect(await client.query(api.notifications.unreadCount, {})).toBe(1);
  });
});

test("marcar como lida não afeta notificação de outra ONG", async () => {
  const t = convexTest(schema, modules);
  const m = await seedDualMember(t);

  await asUser(t, m.userId, async (client) => {
    await client.mutation(api.users.setActiveOrganization, {
      organizationId: m.organizationAId,
    });

    // A notificação é da própria conta, mas pertence à ONG B: na ONG A ativa
    // ela responde como se não existisse e não é alterada.
    await expect(
      client.mutation(api.notifications.markRead, { notificationId: m.inB }),
    ).rejects.toThrow(/n[ãa]o encontrad/i);

    // `markAllRead` na ONG A também não alcança a da ONG B.
    expect(await client.mutation(api.notifications.markAllRead, {})).toBe(1);
  });

  const stored = await t.run(async (ctx) => ({
    a: await ctx.db.get(m.inA),
    b: await ctx.db.get(m.inB),
  }));
  expect(stored.a?.lida).toBe(true);
  expect(stored.b?.lida).toBe(false);

  // O filtro "lidas" também respeita a ONG ativa: a lida da A não aparece na B.
  await asUser(t, m.userId, async (client) => {
    const readIn = async (organizationId: Id<"organizations">) => {
      await client.mutation(api.users.setActiveOrganization, { organizationId });
      return pageIds(
        await client.query(api.notifications.listMine, {
          paginationOpts: firstPage,
          readFilter: "read",
        }),
      );
    };
    expect(await readIn(m.organizationAId)).toEqual([m.inA]);
    expect(await readIn(m.organizationBId)).toEqual([]);
  });
});
