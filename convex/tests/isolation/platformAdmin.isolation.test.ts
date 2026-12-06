import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { api, internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { asUser, seedTwoOrganizations, storeTestImage } from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

type OrgDomainData = {
  dogId: Id<"dogs">;
  personId: Id<"people">;
  occurrenceId: Id<"occurrences">;
  occurrenceTypeId: Id<"occurrence_types">;
  appointmentId: Id<"service_appointments">;
  serviceId: Id<"services">;
};

/**
 * Povoa cada uma das duas ONGs com animais, pessoas, ocorrências e atendimentos/prontuários.
 * O harness seedTwoOrganizations garante que as duas ONGs possuam instâncias independentes.
 */
async function populateDomainEntities(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  adminId: Id<"users">,
): Promise<OrgDomainData> {
  const now = Date.now();

  const dogId = await ctx.db.insert("dogs", {
    organization_id: organizationId,
    nome: "Animal Protegido",
    sexo: "macho",
    porte: "medio",
    castrado: true,
    vacinas_em_dia: true,
    status_atual: "na_ong",
    criado_em: now,
    criado_por: adminId,
  });

  const personId = await ctx.db.insert("people", {
    organization_id: organizationId,
    nome_completo: "Cidadão Voluntário",
    papeis: ["tutor"],
    criado_em: now,
    criado_por: adminId,
  });

  const occurrenceTypeId = await ctx.db.insert("occurrence_types", {
    organization_id: organizationId,
    nome: "Resgate rotineiro",
    categoria: "rotina",
    requer_foto: false,
    gravidade_padrao: "info",
    ativo: true,
    criado_em: now,
  });

  const occurrenceId = await ctx.db.insert("occurrences", {
    organization_id: organizationId,
    occurrence_type_id: occurrenceTypeId,
    dog_id: dogId,
    pessoa_id: personId,
    data_ocorrencia: now,
    gravidade: "info",
    descricao: "Ocorrência sob proteção da ONG",
    atribuivel_a_pessoa: false,
    registrado_por: adminId,
    criado_em: now,
  });

  const serviceId = await ctx.db.insert("services", {
    organization_id: organizationId,
    nome: "Consulta Geral",
    categoria: "consulta",
    valor_padrao: 100,
    ativo: true,
    criado_em: now,
  });

  const appointmentId = await ctx.db.insert("service_appointments", {
    organization_id: organizationId,
    dog_id: dogId,
    solicitante_id: personId,
    veterinario_user_id: adminId,
    tipo_atendimento: "consulta",
    data_atendimento: now,
    status: "agendado",
    historico: "Prontuário e atendimento sob proteção da ONG",
    valor_total: 100,
    desconto_valor: 0,
    servicos: [
      {
        service_id: serviceId,
        quantidade: 1,
        valor_unitario: 100,
      },
    ],
    insumos: [],
    criado_em: now,
    criado_por: adminId,
  });

  return {
    dogId,
    personId,
    occurrenceId,
    occurrenceTypeId,
    appointmentId,
    serviceId,
  };
}

describe("Isolamento Estrutural do Administrador da Plataforma (Issue #30)", () => {
  it("impede estruturalmente leitura e escrita em animais de ambas as ONGs", async () => {
    const t = convexTest(schema, modules);
    const { a, b } = await seedTwoOrganizations(t, populateDomainEntities);
    const storageId = await storeTestImage(t);
    const now = Date.now();

    // Bootstrap do Administrador da Plataforma (conta sem vínculo)
    await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email: "admin-platform@sistema.local",
      password: "password-forte-123",
    });
    const platformAdminId = (await t.query(internal.bootstrap.getUserByEmail, {
      email: "admin-platform@sistema.local",
    }))!;

    // 1. Prova de que NÃO LÊ animais de nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Listagem geral de animais
      await expect(
        client.query(api.dogs.list, {
          paginationOpts: { numItems: 10, cursor: null },
          now,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Consulta de cão da ONG A por id
      await expect(
        client.query(api.dogs.get, {
          dogId: a.extra.dogId,
          now,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Consulta de cão da ONG B por id
      await expect(
        client.query(api.dogs.get, {
          dogId: b.extra.dogId,
          now,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });

    // 2. Prova de que NÃO ESCREVE animais em nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Tentativa de criação de animal
      await expect(
        client.mutation(api.dogs.create, {
          nome: "Invasor",
          especie: "cao",
          sexo: "macho",
          porte: "medio",
          castrado: false,
          vacinas_em_dia: false,
          foto_perfil_storage_id: storageId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Tentativa de alteração de cão da ONG A
      await expect(
        client.mutation(api.dogs.update, {
          dogId: a.extra.dogId,
          nome: "Tentativa de Alteração ONG A",
          especie: "cao",
          sexo: "macho",
          porte: "medio",
          castrado: true,
          vacinas_em_dia: true,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Tentativa de alteração de cão da ONG B
      await expect(
        client.mutation(api.dogs.update, {
          dogId: b.extra.dogId,
          nome: "Tentativa de Alteração ONG B",
          especie: "cao",
          sexo: "macho",
          porte: "medio",
          castrado: true,
          vacinas_em_dia: true,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });
  });

  it("impede estruturalmente leitura e escrita em pessoas de ambas as ONGs", async () => {
    const t = convexTest(schema, modules);
    const { a, b } = await seedTwoOrganizations(t, populateDomainEntities);

    await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email: "admin-platform@sistema.local",
      password: "password-forte-123",
    });
    const platformAdminId = (await t.query(internal.bootstrap.getUserByEmail, {
      email: "admin-platform@sistema.local",
    }))!;

    // 1. Prova de que NÃO LÊ pessoas de nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Listagem geral de pessoas
      await expect(
        client.query(api.people.list, {
          paginationOpts: { numItems: 10, cursor: null },
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Leitura da pessoa da ONG A
      await expect(
        client.query(api.people.get, {
          personId: a.extra.personId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Leitura da pessoa da ONG B
      await expect(
        client.query(api.people.get, {
          personId: b.extra.personId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });

    // 2. Prova de que NÃO ESCREVE pessoas em nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Tentativa de cadastrar pessoa
      await expect(
        client.mutation(api.people.create, {
          nome_completo: "Nova Pessoa Bloqueada",
          telefone: "53999999999",
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Tentativa de atualizar pessoa da ONG A
      await expect(
        client.mutation(api.people.update, {
          personId: a.extra.personId,
          nome_completo: "Nome Alterado ONG A",
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Tentativa de atualizar pessoa da ONG B
      await expect(
        client.mutation(api.people.update, {
          personId: b.extra.personId,
          nome_completo: "Nome Alterado ONG B",
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });
  });

  it("impede estruturalmente leitura e escrita em ocorrências de ambas as ONGs", async () => {
    const t = convexTest(schema, modules);
    const { a, b } = await seedTwoOrganizations(t, populateDomainEntities);
    const now = Date.now();

    await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email: "admin-platform@sistema.local",
      password: "password-forte-123",
    });
    const platformAdminId = (await t.query(internal.bootstrap.getUserByEmail, {
      email: "admin-platform@sistema.local",
    }))!;

    // 1. Prova de que NÃO LÊ ocorrências de nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Listagem geral de ocorrências
      await expect(
        client.query(api.occurrences.listAll, {
          paginationOpts: { numItems: 10, cursor: null },
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Leitura da ocorrência da ONG A
      await expect(
        client.query(api.occurrences.get, {
          occurrenceId: a.extra.occurrenceId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Leitura da ocorrência da ONG B
      await expect(
        client.query(api.occurrences.get, {
          occurrenceId: b.extra.occurrenceId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });

    // 2. Prova de que NÃO ESCREVE ocorrências em nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Tentativa de criação de ocorrência
      await expect(
        client.mutation(api.occurrences.create, {
          dogId: a.extra.dogId,
          occurrenceTypeId: a.extra.occurrenceTypeId,
          descricao: "Tentativa de registro sem vínculo",
          data_ocorrencia: now,
          photo_storage_ids: [],
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Tentativa de retificação na ONG A
      await expect(
        client.mutation(api.occurrences.rectify, {
          originalId: a.extra.occurrenceId,
          descricao: "Tentativa de retificação",
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Tentativa de retificação na ONG B
      await expect(
        client.mutation(api.occurrences.rectify, {
          originalId: b.extra.occurrenceId,
          descricao: "Tentativa de retificação",
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });
  });

  it("impede estruturalmente leitura e escrita em prontuários e atendimentos de ambas as ONGs", async () => {
    const t = convexTest(schema, modules);
    const { a, b } = await seedTwoOrganizations(t, populateDomainEntities);
    const now = Date.now();

    await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email: "admin-platform@sistema.local",
      password: "password-forte-123",
    });
    const platformAdminId = (await t.query(internal.bootstrap.getUserByEmail, {
      email: "admin-platform@sistema.local",
    }))!;

    // 1. Prova de que NÃO LÊ atendimentos/prontuários de nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Listagem geral de atendimentos
      await expect(
        client.query(api.appointments.list, {
          paginationOpts: { numItems: 10, cursor: null },
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Consulta de prontuário/atendimento da ONG A
      await expect(
        client.query(api.appointments.get, {
          appointmentId: a.extra.appointmentId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);

      // Consulta de prontuário/atendimento da ONG B
      await expect(
        client.query(api.appointments.get, {
          appointmentId: b.extra.appointmentId,
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });

    // 2. Prova de que NÃO ESCREVE atendimentos/prontuários em nenhuma das duas ONGs
    await asUser(t, platformAdminId, async (client) => {
      // Tentativa de criação de atendimento/prontuário
      await expect(
        client.mutation(api.appointments.create, {
          dogId: a.extra.dogId,
          veterinarioUserId: a.adminId,
          tipoAtendimento: "consulta",
          dataAtendimento: now,
          historico: "Tentativa de atendimento por admin da plataforma",
          servicos: [
            {
              service_id: a.extra.serviceId,
              quantidade: 1,
              valor_unitario: 100,
            },
          ],
          insumos: [],
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });
  });

  it("garante que não há caminho cross-tenant: o impedimento é arquitetural e uniforme", async () => {
    const t = convexTest(schema, modules);
    const { a } = await seedTwoOrganizations(t, populateDomainEntities);

    await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email: "platform@sistema.local",
      password: "password-forte-123",
    });
    const platformAdminId = (await t.query(internal.bootstrap.getUserByEmail, {
      email: "platform@sistema.local",
    }))!;

    // Mesmo com a conta autenticada e enviando id legítimo da ONG A,
    // o resolveOrgContext exige requireMembership, que barra o platformAdmin
    // antes de qualquer verificação específica de permissão ou filtro de tenant.
    await asUser(t, platformAdminId, async (client) => {
      await expect(
        client.query(api.dogs.get, {
          dogId: a.extra.dogId,
          now: Date.now(),
        }),
      ).rejects.toThrow(/FORBIDDEN|permissão/i);
    });
  });
});
