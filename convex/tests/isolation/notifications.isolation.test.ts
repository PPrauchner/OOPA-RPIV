import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { insertMembership } from "../../lib/memberships";
import { insertNotification } from "../../lib/notifications";
import schema from "../../schema";
import { asUser, seedTwoOrganizations, type ConvexTestClient } from "../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

/**
 * Notificações por ONG (issue #50).
 *
 * `listMine` já filtra por `user_id`, então uma notificação de *outro usuário*
 * da ONG B nunca apareceria para o ator da A, com ou sem filtro por ONG — a
 * sonda não mediria o escopo da organização. Por isso o alvo da ONG B, no
 * contrato, pertence ao **próprio ator** (que tem vínculo nas duas ONGs): só o
 * `organization_id` o separa da lista, do contador e da escrita.
 *
 * As funções que o contrato alcança (`listMine`, `unreadCount`, `markRead`,
 * `markAllRead`) entram na tabela de sondas. `reportDogNotFound` não tem alvo
 * por id — o que ela precisa provar é **quem recebe** o aviso —, então é
 * afirmada à parte, no mesmo estilo do alerta de resgate. A conta com dois
 * vínculos trocando de ONG ativa também é afirmada à parte.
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

  // O ator (admin da A) também é membro da B e tem lá uma notificação sua.
  const foreign = await t.run(async (ctx) => {
    await insertMembership(ctx, {
      user_id: a.adminId,
      organization_id: b.organizationId,
      permissions: ["dogs.read"],
    });
    await ctx.db.patch(a.adminId, { active_organization_id: a.organizationId });
    return await populate(ctx, b.organizationId, a.adminId);
  });

  const probes: Probe<NotificationTarget>[] = [
    {
      name: "notifications.listMine",
      form: "does-not-list",
      call: (client) =>
        client.query(api.notifications.listMine, { paginationOpts: firstPage }),
      resultIds: pageIds,
    },
    // A lista de não lidas e o contador saem juntos: o contador que não fecha
    // com a lista é vazamento sem entrega de registro.
    {
      name: "notifications.listMine (não lidas) + unreadCount",
      form: "does-not-list",
      call: async (client) => ({
        list: await client.query(api.notifications.listMine, {
          paginationOpts: firstPage,
          readFilter: "unread",
        }),
        unread: await client.query(api.notifications.unreadCount, {}),
      }),
      resultIds: (result) => pageIds((result as { list: unknown }).list),
      count: (result) => (result as { unread: number }).unread,
    },
    // `markAllRead` não recebe alvo: o que importa é o que ela *não* toca. A
    // notificação do ator na ONG B tem que continuar não lida.
    {
      name: "notifications.markAllRead",
      form: "does-not-alter",
      call: async (client) => {
        await client.mutation(api.notifications.markAllRead, {});
        return null;
      },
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
    otherOrgTarget: foreign,
    missingTarget: missing,
    targetId: (target) => target.notificationId,
    probes,
    targetState: () =>
      t.run(async (ctx) => ({
        foreign: await ctx.db.get(foreign.notificationId),
        otherAdmin: await ctx.db.get(b.extra.notificationId),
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

test("reportDogNotFound avisa só membros da ONG de quem reporta", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);

  const { reporterId, managerId } = await t.run(async (ctx) => {
    const insertUser = async (nome: string, email: string) =>
      await ctx.db.insert("users", {
        nome,
        name: nome,
        email,
        organizacao: "ONG OOPA",
        ativo: true,
        criado_em: Date.now(),
      });
    const reporterId = await insertUser("Voluntária", "voluntaria-a@ong.local");
    await insertMembership(ctx, {
      user_id: reporterId,
      organization_id: a.organizationId,
      permissions: ["dogs.read"],
    });
    // Gestora com permissão de receber o aviso nas duas ONGs.
    const managerId = await insertUser("Gestora Dupla", "gestora-dupla@ong.local");
    for (const organizationId of [a.organizationId, b.organizationId]) {
      await insertMembership(ctx, {
        user_id: managerId,
        organization_id: organizationId,
        permissions: ["dogs.read", "dogs.create"],
      });
    }
    return { reporterId, managerId };
  });

  await asUser(t, reporterId, (client) =>
    client.mutation(api.notifications.reportDogNotFound, { microchip: "956000013141707" }),
  );

  const unreadIn = async (userId: Id<"users">, organizationId: Id<"organizations">) =>
    await asUser(t, userId, async (client) => {
      await client.mutation(api.users.setActiveOrganization, { organizationId });
      return await client.query(api.notifications.unreadCount, {});
    });

  expect(await unreadIn(a.adminId, a.organizationId)).toBe(1);
  expect(await unreadIn(managerId, a.organizationId)).toBe(1);
  // Nada chega à ONG B: nem ao admin dela, nem à gestora quando está nela.
  expect(await unreadIn(b.adminId, b.organizationId)).toBe(0);
  expect(await unreadIn(managerId, b.organizationId)).toBe(0);
});
