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
 *  2. não abre    — get da ONG A sobre id da ONG B devolve null (igual a não existir)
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
  cpf: string;
};

function basePerson(cpf: string) {
  return {
    nome_completo: "Pessoa Isolamento",
    cpf,
  };
}

test("people respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);

  const { a, b } = await seedTwoOrganizations(t, async (ctx, organizationId) => {
    return await ctx.db.insert("people", {
      organization_id: organizationId,
      nome_completo: "Pessoa Isolamento",
      cpf: CPF_ORG_A,
      papeis: [],
      criado_em: Date.now(),
    });
  });

  // ONG B tem seu próprio CPF para a sonda de unicidade cruzada
  await t.run(async (ctx) => {
    await ctx.db.patch(b.extra, { cpf: CPF_ORG_B });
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
    {
      name: "people.get",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.people.get, { personId: target.personId }),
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
    ownTarget: { personId: a.extra, cpf: CPF_ORG_A },
    otherOrgTarget: { personId: b.extra, cpf: CPF_ORG_B },
    missingTarget: { personId: missingPersonId, cpf: CPF_MISSING },
    targetId: (target) => target.personId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const person = await ctx.db.get("people", b.extra);
        return person ? { nome_completo: person.nome_completo, cpf: person.cpf } : null;
      }),
  });
});
