import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import { asUser, ensureSeeds, seedAdmin, seedUser } from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

test("availableForCreate filtra por permissao do usuario", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const limitedId = await seedUser(t, {
    nome: "Campo",
    email: "campo@ong.local",
    permissions: ["occurrences.read", "occurrences.create_rotina"],
  });

  const adminTypes = await asUser(t, adminId, async (client) =>
    client.query(api.occurrenceTypes.availableForCreate, {}),
  );
  const limitedTypes = await asUser(t, limitedId, async (client) =>
    client.query(api.occurrenceTypes.availableForCreate, {}),
  );

  expect(adminTypes.length).toBeGreaterThan(limitedTypes.length);
  expect(limitedTypes.every((type) => type.categoria === "rotina")).toBe(true);
});

test("desativar tipo usado em vez de excluir", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const typeId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrenceTypes.create, {
      nome: "Tipo Teste",
      categoria: "outro",
      requer_foto: false,
      gravidade_padrao: "info",
    }),
  );

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.occurrenceTypes.setActive, {
      occurrenceTypeId: typeId,
      ativo: false,
    });
  });

  const list = await asUser(t, adminId, async (client) =>
    client.query(api.occurrenceTypes.list, {}),
  );

  expect(list.some((item) => item._id === typeId && !item.ativo)).toBe(true);
});

test("o tipo de retificação não pode ser renomeado, porque a retificação o acha pelo nome", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const retificacao = (
    await asUser(t, adminId, async (client) =>
      client.query(api.occurrenceTypes.list, {}),
    )
  ).find((type) => type.nome === "Correção/Retificação");
  expect(retificacao).toBeDefined();

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.occurrenceTypes.update, {
        occurrenceTypeId: retificacao!._id,
        nome: "Correção",
        categoria: retificacao!.categoria,
        requer_foto: retificacao!.requer_foto,
        gravidade_padrao: retificacao!.gravidade_padrao,
      }),
    ),
  ).rejects.toThrow(/Correção\/Retificação.{0,4} é usado pelo sistema e não pode ser renomeado/);

  // Controle positivo: mexer no resto do tipo, mantendo o nome, continua valendo.
  await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrenceTypes.update, {
      occurrenceTypeId: retificacao!._id,
      nome: "Correção/Retificação",
      categoria: retificacao!.categoria,
      requer_foto: retificacao!.requer_foto,
      gravidade_padrao: "media",
    }),
  );
  const depois = (
    await asUser(t, adminId, async (client) =>
      client.query(api.occurrenceTypes.list, {}),
    )
  ).find((type) => type._id === retificacao!._id);
  expect(depois).toMatchObject({
    nome: "Correção/Retificação",
    gravidade_padrao: "media",
  });
});

async function findSeedType(
  t: ReturnType<typeof convexTest>,
  adminId: Awaited<ReturnType<typeof seedAdmin>>,
  nome: string,
) {
  const type = (
    await asUser(t, adminId, async (client) => client.query(api.occurrenceTypes.list, {}))
  ).find((item) => item.nome === nome);
  expect(type).toBeDefined();
  return type!;
}

test("tipos achados pelo nome (adoção, devolução, denúncia externa...) não podem ser renomeados", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  for (const nome of [
    "Adoção",
    "Devolução a ONG",
    "Transferência de Tutor",
    "Visita de acompanhamento",
    "Denúncia Externa",
  ]) {
    const type = await findSeedType(t, adminId, nome);
    await expect(
      asUser(t, adminId, async (client) =>
        client.mutation(api.occurrenceTypes.update, {
          occurrenceTypeId: type._id,
          nome: `${nome} (renomeado)`,
          categoria: type.categoria,
          requer_foto: type.requer_foto,
          gravidade_padrao: type.gravidade_padrao,
        }),
      ),
    ).rejects.toThrow(/é usado pelo sistema e não pode ser renomeado/);
  }
});

test("a categoria de um tipo reservado não pode ser trocada, mas gravidade e foto sim", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const retificacao = await findSeedType(t, adminId, "Correção/Retificação");
  const outraCategoria = retificacao.categoria === "rotina" ? "clinica" : "rotina";

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.occurrenceTypes.update, {
        occurrenceTypeId: retificacao._id,
        nome: retificacao.nome,
        categoria: outraCategoria,
        requer_foto: retificacao.requer_foto,
        gravidade_padrao: retificacao.gravidade_padrao,
      }),
    ),
  ).rejects.toThrow(/categoria do tipo .{0,4}Correção\/Retificação.{0,4} é usada pelo sistema/);

  // Controle positivo: gravidade padrão e exigência de foto continuam editáveis.
  await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrenceTypes.update, {
      occurrenceTypeId: retificacao._id,
      nome: retificacao.nome,
      categoria: retificacao.categoria,
      requer_foto: !retificacao.requer_foto,
      gravidade_padrao: "alta",
    }),
  );
  const depois = await findSeedType(t, adminId, "Correção/Retificação");
  expect(depois).toMatchObject({
    categoria: retificacao.categoria,
    requer_foto: !retificacao.requer_foto,
    gravidade_padrao: "alta",
  });
});

test("outro tipo não pode assumir um nome reservado, nem na criação nem na edição", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  // Controle positivo: um tipo comum é criado e editado normalmente.
  const typeId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrenceTypes.create, {
      nome: "Tipo Comum",
      categoria: "outro",
      requer_foto: false,
      gravidade_padrao: "info",
    }),
  );

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.occurrenceTypes.update, {
        occurrenceTypeId: typeId,
        nome: "adoção",
        categoria: "outro",
        requer_foto: false,
        gravidade_padrao: "info",
      }),
    ),
  ).rejects.toThrow(/adoção.{0,4} é reservado pelo sistema/);

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.occurrenceTypes.create, {
        nome: "Denúncia Externa",
        categoria: "outro",
        requer_foto: false,
        gravidade_padrao: "info",
      }),
    ),
  ).rejects.toThrow(/Denúncia Externa.{0,4} é reservado pelo sistema/);
});
