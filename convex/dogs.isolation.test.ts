/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { test } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { afirmarContratoDeIsolamento, type Sonda } from "./isolationContract";
import { seedTwoOrganizations } from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

/**
 * `dogs` é o primeiro domínio a consumir o contrato de isolamento (#18). Este
 * arquivo não escreve asserção nenhuma à mão: declara a **tabela de funções**
 * do domínio e entrega ao helper, que afirma as quatro formas. As lanes 3–6
 * fazem o mesmo com os domínios delas.
 */

type AlvoDeCao = {
  dogId: Id<"dogs">;
  microchip: string;
};

const MICROCHIP_ONG_A = "111111111111111";
const MICROCHIP_ONG_B = "222222222222222";
const MICROCHIP_INEXISTENTE = "999999999999999";

function caoBase(organizationId: Id<"organizations">, microchip: string) {
  return {
    organization_id: organizationId,
    nome: "Rex",
    microchip,
    sexo: "macho" as const,
    porte: "medio" as const,
    castrado: true,
    vacinas_em_dia: true,
    status_atual: "na_ong" as const,
    criado_em: Date.now(),
  };
}

test("dogs respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();

  // O harness povoa as duas ONGs igual — é o ponto dele. O cão da ONG B ganha
  // depois um microchip próprio: a unicidade é por organização, e a sonda de
  // busca precisa de um número que só exista do outro lado da fronteira.
  const { a, b } = await seedTwoOrganizations(t, (ctx, organizationId) =>
    ctx.db.insert("dogs", caoBase(organizationId, MICROCHIP_ONG_A)),
  );

  await t.run(async (ctx) => {
    await ctx.db.patch(b.extra, { microchip: MICROCHIP_ONG_B });
  });

  // Um id validamente formatado que nunca existiu em nenhuma ONG: cria e
  // apaga, para ter o mesmo formato de `Id<"dogs">` sem o documento existir.
  const dogInexistente = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert(
      "dogs",
      caoBase(a.organizationId, MICROCHIP_INEXISTENTE),
    );
    await ctx.db.delete(tempId);
    return tempId;
  });

  const sondas: Sonda<AlvoDeCao>[] = [
    {
      nome: "dogs.list",
      forma: "nao-lista",
      chamar: (client) =>
        client.query(api.dogs.list, {
          paginationOpts: { numItems: 50, cursor: null },
          now,
        }),
      idsDoResultado: (resultado) =>
        (resultado as { page: { _id: string }[] }).page.map((dog) => dog._id),
    },
    {
      nome: "dogs.get",
      forma: "nao-abre",
      chamar: (client, alvo) => client.query(api.dogs.get, { dogId: alvo.dogId, now }),
    },
    {
      nome: "dogs.findByMicrochip",
      forma: "nao-abre",
      chamar: (client, alvo) =>
        client.query(api.dogs.findByMicrochip, { microchip: alvo.microchip, now }),
    },
    {
      nome: "dogs.update",
      forma: "nao-altera",
      chamar: (client, alvo) =>
        client.mutation(api.dogs.update, {
          dogId: alvo.dogId,
          nome: "Renomeado pela outra ONG",
          especie: "cao",
          sexo: "macho",
          porte: "medio",
          castrado: true,
          vacinas_em_dia: true,
        }),
    },
    {
      nome: "dogs.changeStatus",
      forma: "nao-altera",
      chamar: (client, alvo) =>
        client.mutation(api.dogs.changeStatus, { dogId: alvo.dogId, status: "adotado" }),
    },
  ];

  await afirmarContratoDeIsolamento<AlvoDeCao>(t, {
    dominio: "dogs",
    ator: a.adminId,
    alvoDaOutraOng: { dogId: b.extra, microchip: MICROCHIP_ONG_B },
    alvoInexistente: { dogId: dogInexistente, microchip: MICROCHIP_INEXISTENTE },
    idDoAlvo: (alvo) => alvo.dogId,
    sondas,
    estadoDoAlvo: () =>
      t.run(async (ctx) => {
        const dog = await ctx.db.get("dogs", b.extra);
        return dog ? { nome: dog.nome, status_atual: dog.status_atual } : null;
      }),
  });
});
