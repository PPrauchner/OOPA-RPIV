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
 * `people` (issue #36). Prova formalmente as quatro formas do contrato de
 * isolamento (ADR 0001) para o domínio de pessoas:
 *
 *  1. não lista   — list da ONG A não devolve pessoa da ONG B
 *  2. não abre    — get da ONG A sobre id da ONG B devolve null (igual a não existir);
 *                   o mesmo vale para o alerta e o histórico que o get carrega e
 *                   para listHistoryByDog com o dogId da ONG B (issue #38)
 *  3. não altera  — update da ONG A sobre id da ONG B é recusado sem efeito
 *  4. não revela  — checkDuplicate e create com CPF da ONG B são indistinguíveis
 *                   de qualquer CPF que nunca foi cadastrado
 *
 * A unicidade de CPF é **por organização**: o mesmo número deve poder entrar
 * em duas ONGs sem conflito, e nunca revelar que existe do outro lado.
 */

// CPF válidos gerados pelo algoritmo de Luhn
const CPF_ORG_A = "39053344705";
const CPF_ORG_B = "52998224725";
const CPF_MISSING = "15350946056"; // válido, nunca inserido

type PersonTarget = {
  personId: Id<"people">;
  dogId: Id<"dogs">;
  cpf: string;
};

type OrgSeed = { personId: Id<"people">; dogId: Id<"dogs"> };

function basePerson(cpf: string) {
  return {
    nome_completo: "Pessoa Isolamento",
    cpf,
  };
}

test("people respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);

  // Cada ONG ganha uma pessoa com alerta vermelho (ocorrência alta atribuível)
  // e um vínculo pessoa-animal (issue #38). Qualquer vazamento de alerta ou de
  // histórico por `people.get` / `people.listHistoryByDog` aparece como conteúdo
  // da ONG B na resposta, e o controle positivo prova que a sonda enxerga esse
  // conteúdo na própria ONG.
  const { a, b } = await seedTwoOrganizations<OrgSeed>(
    t,
    async (ctx, organizationId, adminId) => {
      const personId = await ctx.db.insert("people", {
        organization_id: organizationId,
        nome_completo: "Pessoa Isolamento",
        cpf: CPF_ORG_A,
        papeis: [],
        criado_em: Date.now(),
      });
      const dogId = await ctx.db.insert("dogs", {
        organization_id: organizationId,
        nome: "Rex",
        sexo: "macho",
        porte: "medio",
        castrado: true,
        vacinas_em_dia: true,
        status_atual: "adotado",
        pessoa_atual_id: personId,
        criado_em: Date.now(),
      });
      const occurrenceTypeId = await ctx.db.insert("occurrence_types", {
        organization_id: organizationId,
        nome: "Risco",
        categoria: "risco",
        requer_foto: false,
        gravidade_padrao: "alta",
        ativo: true,
        criado_em: Date.now(),
      });
      await ctx.db.insert("occurrences", {
        organization_id: organizationId,
        dog_id: dogId,
        pessoa_id: personId,
        atribuivel_a_pessoa: true,
        occurrence_type_id: occurrenceTypeId,
        gravidade: "alta",
        data_ocorrencia: Date.now(),
        descricao: "Ocorrencia alta",
        registrado_por: adminId,
        criado_em: Date.now(),
      });
      await ctx.db.insert("person_dog_history", {
        organization_id: organizationId,
        dog_id: dogId,
        pessoa_id: personId,
        inicio: Date.now(),
        tipo_inicio: "adocao",
      });
      return { personId, dogId };
    },
  );

  // ONG B tem seu próprio CPF para a sonda de unicidade cruzada
  await t.run(async (ctx) => {
    await ctx.db.patch(b.extra.personId, { cpf: CPF_ORG_B });
  });

  // Id validamente formatado que nunca existiu
  const missingPersonId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("people", {
      organization_id: a.organizationId,
      nome_completo: "Temporario",
      cpf: CPF_MISSING,
      papeis: [],
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const missingDogId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("dogs", {
      organization_id: a.organizationId,
      nome: "Temporario",
      sexo: "macho",
      porte: "medio",
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<PersonTarget>[] = [
    {
      name: "people.list",
      form: "does-not-list",
      call: (client) =>
        client.query(api.people.list, {
          paginationOpts: { numItems: 50, cursor: null },
        }),
      resultIds: (result) =>
        (result as { page: { _id: string }[] }).page.map((p) => p._id),
    },
    // Devolve alerta e histórico pessoa-animal junto da pessoa: com o alerta
    // vermelho e o vínculo semeados nas duas ONGs, qualquer fatia da ONG B na
    // resposta reprova a sonda.
    {
      name: "people.get (alerta e histórico)",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.people.get, { personId: target.personId }),
    },
    // Histórico por cão: o dogId da ONG B não abre e não se distingue de um
    // cão que nunca existiu.
    {
      name: "people.listHistoryByDog",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.people.listHistoryByDog, { dogId: target.dogId }),
    },
    {
      name: "people.update",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.people.update, {
          personId: target.personId,
          nome_completo: "Editado pela outra ONG",
        }),
    },
    // Forma 4a: checkDuplicate com CPF da ONG B deve ser indistinguível
    // de checar um CPF que nunca existiu em nenhuma ONG
    {
      name: "people.checkDuplicate (CPF)",
      form: "does-not-reveal",
      call: (client, target) =>
        client.query(api.people.checkDuplicate, { cpf: target.cpf }),
    },
    // Forma 4b: create com CPF da ONG B deve ter o mesmo resultado
    // que create com CPF inexistente — ambos cadastram sem conflito
    {
      name: "people.create (unicidade do CPF)",
      form: "does-not-reveal",
      call: (client, target) =>
        client.mutation(api.people.create, {
          ...basePerson(target.cpf),
          // cada chamada pode resultar em IDs diferentes por natureza
        }),
      normalize: () => "cadastrado",
    },
  ];

  await assertIsolationContract<PersonTarget>(t, {
    domain: "people",
    actor: a.adminId,
    ownTarget: { personId: a.extra.personId, dogId: a.extra.dogId, cpf: CPF_ORG_A },
    otherOrgTarget: {
      personId: b.extra.personId,
      dogId: b.extra.dogId,
      cpf: CPF_ORG_B,
    },
    missingTarget: { personId: missingPersonId, dogId: missingDogId, cpf: CPF_MISSING },
    targetId: (target) => target.personId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const person = await ctx.db.get("people", b.extra.personId);
        return person ? { nome_completo: person.nome_completo, cpf: person.cpf } : null;
      }),
  });
});
