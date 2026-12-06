import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import type { Id } from "../../_generated/dataModel";
import {
  assertIsolationContract,
  type IsolationContract,
} from "../../isolationContract";
import { seedTwoOrganizations } from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

/**
 * O contrato é a máquina que decide se um teste de isolamento passa, e quatro
 * lanes vão consumi-lo às cegas. Estes casos são o controle dele: cada um
 * monta uma tabela que **deveria** falhar e afirma que falha. Sem isso não há
 * como distinguir "o domínio está isolado" de "o contrato não mediu nada".
 */

type Target = { dogId: Id<"dogs"> };

async function seedTargets(t: ReturnType<typeof convexTest>) {
  const { a, b } = await seedTwoOrganizations(t, (ctx, organizationId) =>
    ctx.db.insert("dogs", {
      organization_id: organizationId,
      nome: "Rex",
      sexo: "macho" as const,
      porte: "medio" as const,
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong" as const,
      criado_em: Date.now(),
    }),
  );

  const missingDogId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("dogs", {
      organization_id: a.organizationId,
      nome: "Temporario",
      sexo: "macho" as const,
      porte: "medio" as const,
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong" as const,
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const base: Omit<IsolationContract<Target>, "probes"> = {
    domain: "contrato",
    actor: a.adminId,
    ownTarget: { dogId: a.extra },
    otherOrgTarget: { dogId: b.extra },
    missingTarget: { dogId: missingDogId },
    targetId: (target) => target.dogId,
  };

  return base;
}

test("o contrato recusa a sonda que nem sobre o alvo próprio funciona", async () => {
  const t = convexTest(schema, modules);
  const base = await seedTargets(t);

  // A sonda mal configurada falha identicamente sobre o recurso alheio e
  // sobre o inexistente — sem controle positivo, isso passava como verde.
  await expect(
    assertIsolationContract<Target>(t, {
      ...base,
      probes: [
        {
          name: "sonda com argumento errado",
          form: "does-not-open",
          call: () => Promise.reject(new Error("argumento errado")),
        },
      ],
    }),
  ).rejects.toThrow(/controle positivo/);
});

test("o contrato recusa a listagem que não devolve nada para ninguém", async () => {
  const t = convexTest(schema, modules);
  const base = await seedTargets(t);

  await expect(
    assertIsolationContract<Target>(t, {
      ...base,
      probes: [
        {
          name: "listagem sempre vazia",
          form: "does-not-list",
          call: () => Promise.resolve({ page: [] }),
          resultIds: () => [],
        },
      ],
    }),
  ).rejects.toThrow(/controle positivo/);
});

test("o contrato exige `targetState` quando a tabela tem sonda de escrita", async () => {
  const t = convexTest(schema, modules);
  const base = await seedTargets(t);

  await expect(
    assertIsolationContract<Target>(t, {
      ...base,
      probes: [
        {
          name: "escrita idempotente que devolve null",
          form: "does-not-alter",
          call: () => Promise.resolve(null),
        },
      ],
    }),
  ).rejects.toThrow(/targetState/);
});

test("a quarta forma compara as respostas de sucesso, não só a ausência de conteúdo", async () => {
  const t = convexTest(schema, modules);
  const base = await seedTargets(t);

  // As duas respostas são "vazias", e mesmo assim `[]` para o recurso alheio
  // contra `null` para o inexistente é diferença observável.
  await expect(
    assertIsolationContract<Target>(t, {
      ...base,
      probes: [
        {
          name: "vazio de dois formatos",
          form: "does-not-open",
          call: (_client, target) => {
            if (target.dogId === base.ownTarget.dogId) {
              return Promise.resolve({ nome: "Rex" });
            }
            return Promise.resolve(
              target.dogId === base.otherOrgTarget.dogId ? [] : null,
            );
          },
        },
      ],
    }),
  ).rejects.toThrow(/não revela/);
});
