import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api, internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { insertOrganization } from "../../lib/organizations";
import schema from "../../schema";
import { seedTwoOrganizations } from "../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

type Target = Id<"occurrence_types">;

const input = {
  nome: "Visita de rotina",
  categoria: "rotina" as const,
  requer_foto: false,
  gravidade_padrao: "info" as const,
};

/**
 * Issue #54: tipos de ocorrência são da ONG. A ONG A não lista, não edita e
 * não ativa/desativa tipo da ONG B, e a recusa é igual à de um tipo que não
 * existe.
 */
test("tipos de ocorrência respeitam o contrato de isolamento", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const own = t.withIdentity({ subject: a.adminId });
  const other = t.withIdentity({ subject: b.adminId });

  // O mesmo nome nas duas ONGs: a checagem de duplicidade olha só a própria
  // ONG, e por isso não denuncia que a outra já usa esse nome.
  const ownId = await own.mutation(api.occurrenceTypes.create, input);
  const otherId = await other.mutation(api.occurrenceTypes.create, input);
  const missingId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("occurrence_types", {
      ...input,
      organization_id: a.organizationId,
      ativo: true,
      criado_em: Date.now(),
    });
    await ctx.db.delete(id);
    return id;
  });

  // Listagens primeiro: as sondas de escrita abaixo editam e desativam o tipo
  // da própria ONG no controle positivo, e ele sairia de `availableForCreate`.
  const probes: Probe<Target>[] = [
    {
      name: "occurrenceTypes.list",
      form: "does-not-list",
      call: (client) => client.query(api.occurrenceTypes.list, {}),
      resultIds: (result) => (result as { _id: string }[]).map((row) => row._id),
      count: (result) => (result as unknown[]).length,
    },
    {
      name: "occurrenceTypes.availableForCreate",
      form: "does-not-list",
      call: (client) => client.query(api.occurrenceTypes.availableForCreate, {}),
      resultIds: (result) => (result as { _id: string }[]).map((row) => row._id),
      count: (result) => (result as unknown[]).length,
    },
    {
      name: "occurrenceTypes.update",
      form: "does-not-alter",
      call: (client, occurrenceTypeId) =>
        client.mutation(api.occurrenceTypes.update, {
          ...input,
          occurrenceTypeId,
          nome: "Editado",
          gravidade_padrao: "alta",
        }),
    },
    {
      name: "occurrenceTypes.setActive",
      form: "does-not-alter",
      call: (client, occurrenceTypeId) =>
        client.mutation(api.occurrenceTypes.setActive, {
          occurrenceTypeId,
          ativo: false,
        }),
    },
  ];

  await assertIsolationContract(t, {
    domain: "occurrenceTypes",
    actor: a.adminId,
    ownTarget: ownId,
    otherOrgTarget: otherId,
    missingTarget: missingId,
    targetId: (id) => id,
    probes,
    targetState: () => other.query(api.occurrenceTypes.list, {}),
  });

  // As escritas de controle funcionaram na ONG A...
  const proprios = await own.query(api.occurrenceTypes.list, {});
  expect(proprios.find((tipo) => tipo._id === ownId)).toMatchObject({
    nome: "Editado",
    gravidade_padrao: "alta",
    ativo: false,
  });
  // ...e o tipo da ONG B continua exatamente como foi criado.
  const daOutra = await other.query(api.occurrenceTypes.list, {});
  expect(daOutra.find((tipo) => tipo._id === otherId)).toMatchObject({
    ...input,
    ativo: true,
  });
});

/**
 * Os tipos foram **copiados** no provisionamento, não referenciados: editar a
 * cópia de uma ONG não pode alcançar a da outra, nem a semente da plataforma,
 * que segue valendo para a próxima ONG provisionada.
 */
test("editar um tipo numa ONG não altera o da outra nem a semente da plataforma", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  await t.mutation(internal.seeds.provisionOrganization, {
    organizationId: a.organizationId,
  });
  await t.mutation(internal.seeds.provisionOrganization, {
    organizationId: b.organizationId,
  });
  const own = t.withIdentity({ subject: a.adminId });
  const other = t.withIdentity({ subject: b.adminId });

  const castracaoDaOutraAntes = (await other.query(api.occurrenceTypes.list, {})).find(
    (tipo) => tipo.nome === "Castração",
  );
  const castracaoPropria = (await own.query(api.occurrenceTypes.list, {})).find(
    (tipo) => tipo.nome === "Castração",
  );
  expect(castracaoDaOutraAntes).toBeDefined();
  expect(castracaoPropria).toBeDefined();
  // Cópias, não o mesmo documento.
  expect(castracaoPropria?._id).not.toBe(castracaoDaOutraAntes?._id);

  await own.mutation(api.occurrenceTypes.update, {
    occurrenceTypeId: castracaoPropria!._id,
    nome: "Castração em mutirão",
    categoria: "clinica",
    requer_foto: true,
    gravidade_padrao: "media",
  });

  // A ONG B segue com a cópia original.
  const castracaoDaOutraDepois = (await other.query(api.occurrenceTypes.list, {})).find(
    (tipo) => tipo._id === castracaoDaOutraAntes!._id,
  );
  expect(castracaoDaOutraDepois).toEqual(castracaoDaOutraAntes);

  // E uma ONG nova, provisionada depois da edição, recebe a semente intacta.
  const novaId = await t.run((ctx) =>
    insertOrganization(ctx, {
      nome: "ONG Nova",
      cidade: "Uruguaiana",
      slug: "ong-nova",
    }),
  );
  await t.mutation(internal.seeds.provisionOrganization, { organizationId: novaId });
  const tiposDaNova = await t.run((ctx) =>
    ctx.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", novaId))
      .collect(),
  );
  expect(tiposDaNova.map((tipo) => tipo.nome)).toContain("Castração");
  expect(tiposDaNova.map((tipo) => tipo.nome)).not.toContain("Castração em mutirão");
  expect(tiposDaNova.find((tipo) => tipo.nome === "Castração")).toMatchObject({
    categoria: castracaoDaOutraAntes!.categoria,
    requer_foto: castracaoDaOutraAntes!.requer_foto,
    gravidade_padrao: castracaoDaOutraAntes!.gravidade_padrao,
  });
});

/**
 * Ocorrência registrada é imutável. Desativar o tipo tira ele das opções de
 * registro novo, mas a ocorrência antiga continua com a classificação dela.
 */
test("tipo desativado deixa de ser oferecido, sem alterar ocorrências antigas", async () => {
  const t = convexTest(schema, modules);
  const { a } = await seedTwoOrganizations(t);
  const admin = t.withIdentity({ subject: a.adminId });

  const typeId = await admin.mutation(api.occurrenceTypes.create, input);
  const { dogId, occurrenceId } = await t.run(async (ctx) => {
    const dogId = await ctx.db.insert("dogs", {
      organization_id: a.organizationId,
      nome: "Rex",
      sexo: "macho" as const,
      porte: "medio" as const,
      castrado: true,
      vacinas_em_dia: true,
      status_atual: "na_ong" as const,
      criado_em: Date.now(),
    });
    const occurrenceId = await ctx.db.insert("occurrences", {
      organization_id: a.organizationId,
      dog_id: dogId,
      atribuivel_a_pessoa: false,
      occurrence_type_id: typeId,
      gravidade: "info" as const,
      data_ocorrencia: Date.now(),
      descricao: "Registrada antes da desativação",
      registrado_por: a.adminId,
      criado_em: Date.now(),
    });
    return { dogId, occurrenceId };
  });

  // Controle positivo: antes de desativar, o tipo é oferecido.
  expect(
    (await admin.query(api.occurrenceTypes.availableForCreate, {})).map(
      (tipo) => tipo._id,
    ),
  ).toContain(typeId);

  // Controle positivo: antes de desativar, o backend aceita registrar com ele.
  await admin.mutation(api.occurrences.create, {
    dogId,
    occurrenceTypeId: typeId,
    descricao: "Registrada com o tipo ainda ativo",
    data_ocorrencia: Date.now(),
    photo_storage_ids: [],
  });

  await admin.mutation(api.occurrenceTypes.setActive, {
    occurrenceTypeId: typeId,
    ativo: false,
  });

  // Some das opções de registro novo...
  expect(
    (await admin.query(api.occurrenceTypes.availableForCreate, {})).map(
      (tipo) => tipo._id,
    ),
  ).not.toContain(typeId);
  // ...e o backend recusa registrar com ele, não só a tela.
  await expect(
    admin.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: typeId,
      descricao: "Tentativa depois da desativação",
      data_ocorrencia: Date.now(),
      photo_storage_ids: [],
    }),
  ).rejects.toThrow(/Tipo de ocorrência não encontrado/);

  // A ocorrência antiga continua existindo, com o tipo e a categoria dela.
  const antiga = await admin.query(api.occurrences.get, { occurrenceId });
  expect(antiga).toMatchObject({
    occurrence_type_id: typeId,
    type_nome: input.nome,
    categoria: input.categoria,
  });
});
