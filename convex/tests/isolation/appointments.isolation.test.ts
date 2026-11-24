import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { seedTwoOrganizations } from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

/**
 * `appointments.get` (issue #56) é a fonte do comprovante de venda: o
 * documento que a ONG emite com os próprios dados institucionais, nota fiscal
 * inclusive. Um comprovante de outra ONG não abre — e a recusa é idêntica à de
 * um atendimento que nunca existiu.
 */
test("o comprovante de venda de uma ONG não é acessível por outra", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();

  const { a, b } = await seedTwoOrganizations<Id<"service_appointments">>(
    t,
    async (ctx, organizationId, adminId) => {
      const dogId = await ctx.db.insert("dogs", {
        organization_id: organizationId,
        nome: "Cão Atendido",
        sexo: "macho",
        porte: "medio",
        castrado: true,
        vacinas_em_dia: true,
        status_atual: "na_ong",
        criado_em: now,
      });
      return await ctx.db.insert("service_appointments", {
        organization_id: organizationId,
        dog_id: dogId,
        veterinario_user_id: adminId,
        tipo_atendimento: "consulta",
        data_atendimento: now,
        historico: "Consulta de rotina",
        servicos: [],
        insumos: [],
        valor_total: 0,
        status: "realizado",
        criado_em: now,
      });
    },
  );

  const missingAppointmentId = await t.run(async (ctx) => {
    const appointment = await ctx.db.get("service_appointments", a.extra);
    if (!appointment) {
      throw new Error("atendimento da ONG A não foi semeado");
    }
    const tempId = await ctx.db.insert("service_appointments", {
      organization_id: appointment.organization_id,
      dog_id: appointment.dog_id,
      veterinario_user_id: appointment.veterinario_user_id,
      tipo_atendimento: appointment.tipo_atendimento,
      data_atendimento: appointment.data_atendimento,
      historico: appointment.historico,
      servicos: [],
      insumos: [],
      valor_total: 0,
      status: appointment.status,
      criado_em: now,
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<Id<"service_appointments">>[] = [
    {
      name: "appointments.get",
      form: "does-not-open",
      call: (client, appointmentId) =>
        client.query(api.appointments.get, { appointmentId }),
    },
  ];

  await assertIsolationContract(t, {
    domain: "appointments",
    actor: a.adminId,
    ownTarget: a.extra,
    otherOrgTarget: b.extra,
    missingTarget: missingAppointmentId,
    targetId: (target) => target,
    probes,
  });
});
