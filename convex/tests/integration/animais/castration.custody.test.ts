/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import schema from "../../../schema";
import { asUser, ensureSeeds, seedAdmin } from "../../support/testHelpers";
import { defineTestModules } from "../../support/testModules";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

/**
 * R2 do PRD #162: concluir uma castração sem animal vinculado cria o animal
 * com guardião (o solicitante), mas **sem abrir guarda**. Guardião sem guarda
 * vigente é estado legado, tolerado no carregamento. Se a castração deve abrir
 * guarda é decisão de regra, fora desta refatoração: este teste fixa o
 * comportamento de hoje para a refatoração não mudá-lo sem querer.
 */
test("concluir castração sem animal cria o animal com guardião e sem abrir guarda", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const personId = await asUser(t, adminId, async (client) =>
    client.mutation(api.people.create, {
      nome_completo: "Solicitante Castração",
      cpf: "39053344705",
    }),
  );
  const castrationId = await asUser(t, adminId, async (client) =>
    client.mutation(api.castration.create, {
      pessoa_id: personId,
      animal_descricao: { nome: "Mel", especie: "gato", porte: "pequeno", sexo: "femea" },
    }),
  );

  const dogId = await asUser(t, adminId, async (client) =>
    client.mutation(api.castration.markRealizada, { castrationId }),
  );

  const dog = await t.run(async (ctx) => ctx.db.get("dogs", dogId));
  expect(dog?.pessoa_atual_id).toBe(personId);

  const history = await t.run(async (ctx) => ctx.db.query("person_dog_history").collect());
  expect(history.filter((row) => row.dog_id === dogId)).toHaveLength(0);
  expect(history.filter((row) => row.pessoa_id === personId)).toHaveLength(0);
});
