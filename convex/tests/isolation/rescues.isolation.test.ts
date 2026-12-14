import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { insertMembership } from "../../lib/memberships";
import {
  asUser,
  seedTwoOrganizations,
  type ConvexTestClient,
} from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

/**
 * Resgates por ONG (issue #48). A fila, a abertura e a alteração de resgate
 * passam pelo contrato de isolamento; o alerta de gravidade alta é afirmado à
 * parte, porque o que ele precisa provar é **quem recebe** — só membros da ONG
 * do resgate, e só pela preferência do vínculo com ela.
 */

type RescueTarget = {
  rescueId: Id<"rescue_requests">;
  dogId: Id<"dogs">;
  personId: Id<"people">;
};

async function populate(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<RescueTarget> {
  const now = Date.now();
  const dogId = await ctx.db.insert("dogs", {
    organization_id: organizationId,
    nome: "Bolt",
    sexo: "macho",
    porte: "medio",
    castrado: false,
    vacinas_em_dia: false,
    status_atual: "na_ong",
    criado_em: now,
    criado_por: adminId,
  });
  const personId = await ctx.db.insert("people", {
    organization_id: organizationId,
    nome_completo: "Solicitante de Teste",
    criado_em: now,
  });
  const rescueId = await ctx.db.insert("rescue_requests", {
    organization_id: organizationId,
    tipo: "atropelado",
    gravidade: "media",
    descricao_solicitante: "Cão ferido na avenida.",
    status: "aberta",
    fotos: [],
    criado_por: adminId,
    criado_em: now,
  });
  return { rescueId, dogId, personId };
}

/** Ids validamente formatados que nunca existiram em ONG nenhuma. */
async function missingTarget(
  t: ConvexTestClient,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<RescueTarget> {
  return await t.run(async (ctx) => {
    const target = await populate(ctx, organizationId, adminId);
    await ctx.db.delete(target.rescueId);
    await ctx.db.delete(target.dogId);
    await ctx.db.delete(target.personId);
    return target;
  });
}

const ids = (result: unknown) => (result as { _id: string }[]).map((item) => item._id);

test("rescues respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t, populate);
  const missing = await missingTarget(t, a.organizationId, a.adminId);

  const probes: Probe<RescueTarget>[] = [
    {
      name: "rescues.list",
      form: "does-not-list",
      call: (client) => client.query(api.rescues.list, {}),
      resultIds: ids,
    },
    {
      name: "rescues.list (filtro por status)",
      form: "does-not-list",
      call: (client) => client.query(api.rescues.list, { status: "aberta" }),
      resultIds: ids,
    },
    {
      name: "rescues.get",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.rescues.get, { rescueId: target.rescueId }),
    },
    {
      name: "rescues.updateStatus",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.rescues.updateStatus, {
          rescueId: target.rescueId,
          status: "em_atendimento",
        }),
    },
    {
      name: "rescues.setOngDescription",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.rescues.setOngDescription, {
          rescueId: target.rescueId,
          descricao_ong: "Escrito pela outra ONG",
        }),
    },
    // Criar é permitido; o que não pode é ligar o resgate a cão ou pessoa de
    // outra ONG — nem denunciar, pelo erro, que eles existem lá.
    {
      name: "rescues.create (cão de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.rescues.create, {
          tipo: "atropelado",
          gravidade: "baixa",
          descricao_solicitante: "Resgate ligado a cão.",
          dog_id: target.dogId,
          photo_storage_ids: [],
        }),
      normalize: () => "id criado",
    },
    {
      name: "rescues.create (solicitante de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.rescues.create, {
          tipo: "atropelado",
          gravidade: "baixa",
          descricao_solicitante: "Resgate ligado a solicitante.",
          solicitante_id: target.personId,
          photo_storage_ids: [],
        }),
      normalize: () => "id criado",
    },
  ];

  await assertIsolationContract(t, {
    domain: "rescues",
    actor: a.adminId,
    ownTarget: a.extra,
    otherOrgTarget: b.extra,
    missingTarget: missing,
    targetId: (target) => target.rescueId,
    probes,
    targetState: () =>
      t.run(async (ctx) => ({
        rescue: await ctx.db.get(b.extra.rescueId),
        rescuesOfB: (await ctx.db.query("rescue_requests").collect()).filter(
          (rescue) => rescue.organization_id === b.organizationId,
        ).length,
      })),
  });
});

async function createHighSeverityRescue(t: ConvexTestClient, creatorId: Id<"users">) {
  return await asUser(t, creatorId, (client) =>
    client.mutation(api.rescues.create, {
      tipo: "atropelado",
      gravidade: "alta",
      descricao_solicitante: "Cão atropelado, atendimento urgente.",
      photo_storage_ids: [],
    }),
  );
}

async function unreadIn(
  t: ConvexTestClient,
  userId: Id<"users">,
  organizationId: Id<"organizations">,
) {
  return await asUser(t, userId, async (client) => {
    await client.mutation(api.users.setActiveOrganization, { organizationId });
    return await client.query(api.notifications.unreadCount, {});
  });
}

test("alerta de gravidade alta chega só a membros da ONG do resgate", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);

  await createHighSeverityRescue(t, a.volunteerId);

  // O admin da ONG A gerencia resgates e recebe; o da ONG B, com a mesma
  // permissão e preferência ligada, não é membro — não pode ser acionado.
  expect(await unreadIn(t, a.adminId, a.organizationId)).toBe(1);
  expect(await unreadIn(t, b.adminId, b.organizationId)).toBe(0);
});

test("a preferência de alerta vale por vínculo, não pela conta", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);

  // Gestora membro das duas ONGs: desligou o alerta na A, mantém na B.
  const managerId = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      nome: "Gestora Dupla",
      name: "Gestora Dupla",
      email: "gestora-dupla@ong.local",
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: a.organizationId,
      permissions: ["rescues.read", "rescues.manage"],
      receber_alertas_resgate: false,
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: b.organizationId,
      permissions: ["rescues.read", "rescues.manage"],
      receber_alertas_resgate: true,
    });
    return userId;
  });

  await createHighSeverityRescue(t, a.volunteerId);
  expect(await unreadIn(t, managerId, a.organizationId)).toBe(0);
  expect(await unreadIn(t, managerId, b.organizationId)).toBe(0);

  await createHighSeverityRescue(t, b.volunteerId);
  expect(await unreadIn(t, managerId, a.organizationId)).toBe(0);
  expect(await unreadIn(t, managerId, b.organizationId)).toBe(1);
});
