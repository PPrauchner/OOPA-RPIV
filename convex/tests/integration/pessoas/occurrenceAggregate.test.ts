import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";

import { api } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import { Occurrence } from "../../../domain/entities/Occurrence";
import { OccurrenceRepository } from "../../../repositories/OccurrenceRepository";
import { PublicReportRepository } from "../../../repositories/PublicReportRepository";
import schema from "../../../schema";
import {
  asUser,
  ensureSeeds,
  ensureTestOrganization,
  seedAdmin,
  storeTestImage,
  TEST_ORGANIZATION_SLUG,
} from "../../support/testHelpers";
import { defineTestModules } from "../../support/testModules";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

async function setup() {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const organizationId = await t.run(async (ctx) => ensureTestOrganization(ctx));
  const types = await asUser(t, adminId, async (client) =>
    client.query(api.occurrenceTypes.list, {}),
  );
  const typeId = (nome: string) => {
    const type = types.find((item) => item.nome === nome);
    if (!type) {
      throw new Error(`Tipo ${nome} nao encontrado`);
    }
    return type._id;
  };
  const storageId = await storeTestImage(t);
  const dogId = await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      microchip: "333333333333333",
      nome: "Bento",
      especie: "cao",
      sexo: "macho",
      porte: "medio",
      castrado: false,
      vacinas_em_dia: false,
      foto_perfil_storage_id: storageId,
    }),
  );
  return { t, adminId, organizationId, typeId, storageId, dogId };
}

test("save → findById devolve a ocorrência com as fotos", async () => {
  const { t, adminId, organizationId, typeId, storageId, dogId } = await setup();
  const occurrence = Occurrence.record({
    dogId,
    type: { id: typeId("Denúncia Externa"), categoria: "denuncia_externa", gravidadePadrao: "media" },
    descricao: "Ida e volta",
    dataOcorrencia: 1_700_000_000_000,
    localDescricao: "Praça",
    photoStorageIds: [storageId, storageId],
  });

  const loaded = await t.run(async (ctx) => {
    const repository = new OccurrenceRepository(ctx.db, organizationId);
    const id = await repository.save(organizationId, occurrence, adminId);
    const found = await repository.findById(id);
    return {
      id,
      foundId: found?.id,
      document: found?.toDocument(),
      photos: found?.photos.map((photo) => photo.toDocument()),
    };
  });

  expect(loaded.foundId).toBe(loaded.id);
  expect(loaded.document).toEqual(occurrence.toDocument());
  expect(loaded.photos).toEqual(occurrence.photos.map((photo) => photo.toDocument()));
});

test("retificar grava uma ocorrência nova e deixa a original intacta", async () => {
  const { t, adminId, typeId, storageId, dogId } = await setup();
  const originalId: Id<"occurrences"> = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.create, {
      dogId,
      occurrenceTypeId: typeId("Denúncia Externa"),
      descricao: "Texto original",
      data_ocorrencia: 1_700_000_000_000,
      photo_storage_ids: [storageId],
    }),
  );
  const read = () =>
    t.run(async (ctx) => ({
      occurrence: await ctx.db.get("occurrences", originalId),
      photos: await ctx.db.query("occurrence_photos").collect(),
    }));
  const before = await read();

  const rectificationId = await asUser(t, adminId, async (client) =>
    client.mutation(api.occurrences.rectify, {
      originalId,
      descricao: "Texto corrigido",
    }),
  );

  expect(rectificationId).not.toBe(originalId);
  expect(await read()).toEqual(before);
  const rectification = await t.run(async (ctx) => ctx.db.get("occurrences", rectificationId));
  expect(rectification?.original_id).toBe(originalId);
});

async function createReport(t: ReturnType<typeof convexTest>) {
  return await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "maus_tratos",
    descricao: "Relato do portal.",
    photo_storage_ids: [await storeTestImage(t)],
  });
}

test("conversão que falha ao marcar a denúncia não deixa ocorrência gravada (R6)", async () => {
  const { t, adminId } = await setup();
  const reportId = await createReport(t);
  const failure = vi
    .spyOn(PublicReportRepository.prototype, "update")
    .mockRejectedValue(new Error("falha depois de gravar a ocorrência"));

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.publicReports.convertToOccurrence, { publicReportId: reportId }),
    ),
  ).rejects.toThrow("falha depois de gravar a ocorrência");
  expect(failure).toHaveBeenCalled();
  failure.mockRestore();

  const state = await t.run(async (ctx) => ({
    report: await ctx.db.get("public_reports", reportId),
    occurrences: await ctx.db.query("occurrences").collect(),
    photos: await ctx.db.query("occurrence_photos").collect(),
  }));
  expect(state.report?.status).toBe("novo");
  expect(state.occurrences).toHaveLength(0);
  expect(state.photos).toHaveLength(0);
});
