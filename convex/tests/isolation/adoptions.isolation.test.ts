import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { ensureSeeds, seedTwoOrganizations } from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

/**
 * `adoptions` (issue #41). Prova que registrar uma adoção exige que o cão
 * e a pessoa pertençam à ONG do ator — nenhuma mutation de adoção pode
 * alcançar ou alterar recursos de outra organização.
 */

type AdoptionTarget = {
  dogId: Id<"dogs">;
  personId: Id<"people">;
};

const ADOPTION_PAYLOAD = {
  data_adocao: Date.now(),
  numero_termo_adocao: "TERM-ISO-001",
  confirmou_documentos: true,
  confirmou_orientacoes: true,
  condicoes_adocao: "Retornar em 30 dias se necessario.",
};

test("adoptions respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);

  const { a, b } = await seedTwoOrganizations<AdoptionTarget>(
    t,
    async (ctx, organizationId, adminId) => {
      const dogId = await ctx.db.insert("dogs", {
        organization_id: organizationId,
        nome: "Cão Isolamento",
        sexo: "macho",
        porte: "medio",
        castrado: true,
        vacinas_em_dia: true,
        status_atual: "na_ong",
        criado_em: Date.now(),
      });

      const personId = await ctx.db.insert("people", {
        organization_id: organizationId,
        nome_completo: "Pessoa Isolamento",
        cpf: adminId.slice(-11), // gera cpf diferente por ONG usando parte do adminId
        papeis: [],
        criado_em: Date.now(),
      });

      return { dogId, personId };
    },
  );

  // Id validamente formatado que nunca existiu
  const missingDogId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("dogs", {
      organization_id: a.organizationId,
      nome: "Temp",
      sexo: "macho",
      porte: "medio",
      castrado: false,
      vacinas_em_dia: false,
      status_atual: "na_ong",
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const missingPersonId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("people", {
      organization_id: a.organizationId,
      nome_completo: "Temporario",
      papeis: [],
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<AdoptionTarget>[] = [
    // Avaliar adoção com cão da ONG B deve devolver notFound (não revela recurso alheio)
    {
      name: "adoptions.evaluatePerson (cão da ONG B)",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.adoptions.evaluatePerson, {
          dogId: target.dogId,
          personId: a.extra.personId, // pessoa da ONG A — só o cão é alheio
        }),
    },
    // Registrar adoção com cão da ONG B é recusado sem efeito
    {
      name: "adoptions.create (cão da ONG B)",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.adoptions.create, {
          dogId: target.dogId,
          personId: a.extra.personId,
          responsavel_ong_user_id: a.adminId,
          ...ADOPTION_PAYLOAD,
        }),
    },
  ];

  await assertIsolationContract<AdoptionTarget>(t, {
    domain: "adoptions",
    actor: a.adminId,
    ownTarget: a.extra,
    otherOrgTarget: b.extra,
    missingTarget: { dogId: missingDogId, personId: missingPersonId },
    targetId: (target) => target.dogId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const dog = await ctx.db.get("dogs", b.extra.dogId);
        return dog
          ? {
              nome: dog.nome,
              status_atual: dog.status_atual,
              pessoa: dog.pessoa_atual_id,
            }
          : null;
      }),
  });
});
