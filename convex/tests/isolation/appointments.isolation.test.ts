/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { insertMembership } from "../../lib/memberships";
import { asUser, seedTwoOrganizations, type ConvexTestClient } from "../support/testHelpers";
import schema from "../../schema";

const modules = import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]);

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
      call: (client, appointmentId) => client.query(api.appointments.get, { appointmentId }),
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

/**
 * Atendimentos e prontuários por ONG (issue #51). O alvo carrega o que uma
 * ONG pode tentar alcançar na outra: o atendimento concluído (com prontuário),
 * um atendimento ainda agendado (para o cancelamento), e o animal, a pessoa,
 * o serviço, o insumo e o veterinário a que um atendimento novo se ligaria.
 */
type ClinicalTarget = {
  appointmentId: Id<"service_appointments">;
  scheduledAppointmentId: Id<"service_appointments">;
  recordId: Id<"medical_records">;
  dogId: Id<"dogs">;
  personId: Id<"people">;
  serviceId: Id<"services">;
  supplyId: Id<"supplies">;
  vetId: Id<"users">;
};

async function populateClinical(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  vetId: Id<"users">,
): Promise<ClinicalTarget> {
  const now = Date.now();
  // A marcação de veterinário é da conta (issue #25): o admin de cada ONG
  // atende, e é ele quem assina os atendimentos semeados.
  await ctx.db.patch(vetId, { veterinario: true });
  const dogId = await ctx.db.insert("dogs", {
    organization_id: organizationId,
    nome: "Cão Atendido",
    sexo: "macho",
    porte: "medio",
    castrado: true,
    vacinas_em_dia: true,
    status_atual: "na_ong",
    microchip: "123456789012345",
    criado_em: now,
  });
  const personId = await ctx.db.insert("people", {
    organization_id: organizationId,
    nome_completo: "Tutor Atendido",
    criado_em: now,
  });
  const serviceId = await ctx.db.insert("services", {
    organization_id: organizationId,
    nome: "Consulta clínica",
    categoria: "consulta",
    valor_padrao: 80,
    ativo: true,
    criado_em: now,
  });
  const supplyId = await ctx.db.insert("supplies", {
    organization_id: organizationId,
    nome: "Soro fisiológico",
    categoria: "medicamento",
    valor_padrao: 10,
    ativo: true,
    criado_em: now,
  });
  const appointment = {
    organization_id: organizationId,
    dog_id: dogId,
    solicitante_id: personId,
    veterinario_user_id: vetId,
    tipo_atendimento: "consulta" as const,
    data_atendimento: now,
    historico: "Consulta de rotina",
    servicos: [],
    insumos: [],
    valor_total: 0,
    criado_em: now,
  };
  const appointmentId = await ctx.db.insert("service_appointments", {
    ...appointment,
    status: "realizado",
  });
  const scheduledAppointmentId = await ctx.db.insert("service_appointments", {
    ...appointment,
    status: "agendado",
  });
  const recordId = await ctx.db.insert("medical_records", {
    organization_id: organizationId,
    dog_id: dogId,
    appointment_id: appointmentId,
    data_atendimento: now,
    tipo: "consulta",
    veterinario_user_id: vetId,
    diagnostico: "Saudável",
    anexos: [],
    criado_em: now,
  });
  return {
    appointmentId,
    scheduledAppointmentId,
    recordId,
    dogId,
    personId,
    serviceId,
    supplyId,
    vetId,
  };
}

/** Ids validamente formatados que nunca existiram em ONG nenhuma. */
async function missingClinicalTarget(
  t: ConvexTestClient,
  organizationId: Id<"organizations">,
): Promise<ClinicalTarget> {
  return await t.run(async (ctx) => {
    const vetId = await ctx.db.insert("users", {
      nome: "Conta Removida",
      name: "Conta Removida",
      email: "removida@ong.local",
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: Date.now(),
    });
    const target = await populateClinical(ctx, organizationId, vetId);
    await ctx.db.delete(target.recordId);
    await ctx.db.delete(target.appointmentId);
    await ctx.db.delete(target.scheduledAppointmentId);
    await ctx.db.delete(target.dogId);
    await ctx.db.delete(target.personId);
    await ctx.db.delete(target.serviceId);
    await ctx.db.delete(target.supplyId);
    await ctx.db.delete(vetId);
    return target;
  });
}

const FIRST_PAGE = { numItems: 50, cursor: null };

const appointmentIds = (result: unknown) =>
  (result as { page: { _id: string }[] }).page.map((item) => item._id);

/** O prontuário é conferido pelo atendimento que o gerou — o id do alvo. */
const recordAppointmentIds = (result: unknown) =>
  (result as { page: { appointment_id?: string }[] }).page.flatMap((record) =>
    record.appointment_id ? [record.appointment_id] : [],
  );

/** Um atendimento válido na ONG A; cada sonda troca um campo pelo do alvo. */
function validCreateArgs(own: ClinicalTarget) {
  return {
    dogId: own.dogId,
    veterinarioUserId: own.vetId,
    tipoAtendimento: "consulta" as const,
    dataAtendimento: Date.now(),
    historico: "Atendimento novo",
    servicos: [],
    insumos: [],
  };
}

test("atendimentos e prontuários respeitam o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t, populateClinical);
  const missing = await missingClinicalTarget(t, a.organizationId);
  const own = a.extra;

  const probes: Probe<ClinicalTarget>[] = [
    {
      name: "appointments.list",
      form: "does-not-list",
      call: (client) => client.query(api.appointments.list, { paginationOpts: FIRST_PAGE }),
      resultIds: appointmentIds,
    },
    {
      name: "appointments.list (filtro por animal)",
      form: "does-not-list",
      call: (client, target) =>
        client.query(api.appointments.list, {
          paginationOpts: FIRST_PAGE,
          dogId: target.dogId,
        }),
      resultIds: appointmentIds,
    },
    {
      name: "appointments.list (filtro por solicitante)",
      form: "does-not-list",
      call: (client, target) =>
        client.query(api.appointments.list, {
          paginationOpts: FIRST_PAGE,
          solicitanteId: target.personId,
        }),
      resultIds: appointmentIds,
    },
    {
      name: "appointments.listMedicalRecordsByDog",
      form: "does-not-list",
      call: (client, target) =>
        client.query(api.appointments.listMedicalRecordsByDog, {
          dogId: target.dogId,
          paginationOpts: FIRST_PAGE,
        }),
      resultIds: recordAppointmentIds,
    },
    {
      name: "appointments.get (com prontuário)",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.appointments.get, { appointmentId: target.appointmentId }),
    },
    {
      name: "appointments.complete (reescreve o prontuário)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.complete, {
          appointmentId: target.appointmentId,
          medicalRecord: { diagnostico: "Reescrito pela outra ONG" },
        }),
    },
    {
      name: "appointments.cancel",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.cancel, {
          appointmentId: target.scheduledAppointmentId,
        }),
    },
    // Criar é permitido; o que não pode é ligar o atendimento a animal,
    // pessoa, serviço, insumo ou veterinário de outra ONG — nem denunciar,
    // pelo erro, que eles existem lá.
    {
      name: "appointments.create (animal de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.create, {
          ...validCreateArgs(own),
          dogId: target.dogId,
        }),
      normalize: () => "id criado",
    },
    {
      name: "appointments.create (solicitante de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.create, {
          ...validCreateArgs(own),
          solicitanteId: target.personId,
        }),
      normalize: () => "id criado",
    },
    {
      name: "appointments.create (veterinário de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.create, {
          ...validCreateArgs(own),
          veterinarioUserId: target.vetId,
        }),
      normalize: () => "id criado",
    },
    {
      name: "appointments.create (serviço de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.create, {
          ...validCreateArgs(own),
          servicos: [{ service_id: target.serviceId, quantidade: 1, valor_unitario: 80 }],
        }),
      normalize: () => "id criado",
    },
    {
      name: "appointments.create (insumo de outra ONG)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.appointments.create, {
          ...validCreateArgs(own),
          insumos: [{ supply_id: target.supplyId, quantidade: 1, valor_unitario: 10 }],
        }),
      normalize: () => "id criado",
    },
  ];

  await assertIsolationContract(t, {
    domain: "appointments",
    actor: a.adminId,
    ownTarget: own,
    otherOrgTarget: b.extra,
    missingTarget: missing,
    targetId: (target) => target.appointmentId,
    probes,
    targetState: () =>
      t.run(async (ctx) => ({
        appointment: await ctx.db.get(b.extra.appointmentId),
        scheduled: await ctx.db.get(b.extra.scheduledAppointmentId),
        record: await ctx.db.get(b.extra.recordId),
        appointmentsOfB: (await ctx.db.query("service_appointments").collect()).filter(
          (item) => item.organization_id === b.organizationId,
        ).length,
        recordsOfB: (await ctx.db.query("medical_records").collect()).filter(
          (item) => item.organization_id === b.organizationId,
        ).length,
      })),
  });
});

/**
 * A marcação de veterinário é da conta e a acompanha entre ONGs; o
 * atendimento, o prontuário e o animal são da ONG em que ela está operando.
 */
test("veterinário com vínculo em duas ONGs registra e vê o histórico clínico de cada uma em separado", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t, populateClinical);

  const vetId = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      nome: "Dra. Dupla",
      name: "Dra. Dupla",
      email: "dra.dupla@ong.local",
      organizacao: "Clínica Parceira",
      ativo: true,
      veterinario: true,
      criado_em: Date.now(),
    });
    for (const organizationId of [a.organizationId, b.organizationId]) {
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: organizationId,
        permissions: ["appointments.read", "appointments.create", "appointments.manage"],
      });
    }
    return userId;
  });

  async function attendIn(organization: typeof a) {
    return await asUser(t, vetId, async (client) => {
      await client.mutation(api.users.setActiveOrganization, {
        organizationId: organization.organizationId,
      });
      const appointmentId = await client.mutation(api.appointments.create, {
        ...validCreateArgs(organization.extra),
        veterinarioUserId: vetId,
        historico: `Atendimento na ${organization.organizationId}`,
      });
      await client.mutation(api.appointments.complete, {
        appointmentId,
        medicalRecord: { diagnostico: "Otite" },
      });
      return appointmentId;
    });
  }

  async function historyIn(organization: typeof a) {
    return await asUser(t, vetId, async (client) => {
      await client.mutation(api.users.setActiveOrganization, {
        organizationId: organization.organizationId,
      });
      const [appointments, records, veterinarians] = await Promise.all([
        client.query(api.appointments.list, { paginationOpts: FIRST_PAGE }),
        client.query(api.appointments.listMedicalRecordsByDog, {
          dogId: organization.extra.dogId,
          paginationOpts: FIRST_PAGE,
        }),
        client.query(api.appointments.listVeterinarians, {}),
      ]);
      return {
        appointments: appointmentIds(appointments),
        records: recordAppointmentIds(records),
        veterinarians: veterinarians.map((vet) => vet._id),
      };
    });
  }

  const inA = await attendIn(a);
  const inB = await attendIn(b);

  // Nascem na ONG ativa, ligados ao animal dela.
  const born = await t.run(async (ctx) => {
    const records = await ctx.db.query("medical_records").collect();
    return await Promise.all(
      [inA, inB].map(async (appointmentId) => {
        const appointment = await ctx.db.get(appointmentId);
        const record = records.find((item) => item.appointment_id === appointmentId);
        return {
          appointment: [appointment?.organization_id, appointment?.dog_id],
          record: [record?.organization_id, record?.dog_id],
        };
      }),
    );
  });
  expect(born).toEqual([
    {
      appointment: [a.organizationId, a.extra.dogId],
      record: [a.organizationId, a.extra.dogId],
    },
    {
      appointment: [b.organizationId, b.extra.dogId],
      record: [b.organizationId, b.extra.dogId],
    },
  ]);

  // Cada ONG mostra só o próprio histórico; a marcação de veterinário vale nas duas.
  const historyA = await historyIn(a);
  const historyB = await historyIn(b);

  expect(historyA.appointments).toContain(inA);
  expect(historyA.appointments).not.toContain(inB);
  expect(historyA.records).toEqual(expect.arrayContaining([inA, a.extra.appointmentId]));
  expect(historyA.records).not.toContain(inB);
  expect(historyA.veterinarians).toContain(vetId);

  expect(historyB.appointments).toContain(inB);
  expect(historyB.appointments).not.toContain(inA);
  expect(historyB.records).toEqual(expect.arrayContaining([inB, b.extra.appointmentId]));
  expect(historyB.records).not.toContain(inA);
  expect(historyB.veterinarians).toContain(vetId);
});
