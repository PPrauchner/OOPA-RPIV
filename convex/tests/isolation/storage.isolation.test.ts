import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { assertIsolationContract } from "../../isolationContract";
import schema from "../../schema";
import {
  asUser,
  seedTwoOrganizations,
  storeTestImage,
  storeTestPdf,
} from "../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

async function snapshot(response: Response) {
  return {
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    body: await response.text(),
  };
}

for (const kind of ["dog_photo", "occurrence_photo", "private_file"] as const) {
  test(`${kind}: nega outra ONG igual a arquivo inexistente`, async () => {
    const t = convexTest(schema, modules);
    const storedFiles =
      kind === "private_file"
        ? [
            await storeTestPdf(t, 1),
            await storeTestPdf(t, 2),
            await storeTestPdf(t, 3),
            await storeTestPdf(t, 4),
          ]
        : [
            await storeTestImage(t, 1),
            await storeTestImage(t, 2),
            await storeTestImage(t, 3),
            await storeTestImage(t, 4),
          ];
    let ownerIndex = 0;
    const populate = async (
      ctx: MutationCtx,
      organizationId: Id<"organizations">,
      adminId: Id<"users">,
    ) => {
      const storageId = storedFiles[ownerIndex++];
      if (!storageId) throw new Error("Arquivo de fixture ausente");
      if (kind === "private_file")
        return await ctx.db.insert("private_files", {
          organization_id: organizationId,
          storage_id: storageId,
          kind: "adoption_document",
        });
      const dogId = await ctx.db.insert("dogs", {
        organization_id: organizationId,
        nome: "Rex",
        sexo: "macho",
        porte: "medio",
        castrado: false,
        vacinas_em_dia: false,
        status_atual: "na_ong",
        criado_em: 1,
      });
      if (kind === "dog_photo") {
        const photoId = await ctx.db.insert("dog_photos", {
          organization_id: organizationId,
          dog_id: dogId,
          storage_id: storageId,
          criado_em: 1,
        });
        await ctx.db.delete(dogId);
        return photoId;
      }
      const typeId = await ctx.db.insert("occurrence_types", {
        organization_id: organizationId,
        nome: "Rotina",
        categoria: "rotina",
        requer_foto: false,
        gravidade_padrao: "baixa",
        ativo: true,
        criado_em: 1,
      });
      const occurrenceId = await ctx.db.insert("occurrences", {
        organization_id: organizationId,
        occurrence_type_id: typeId,
        atribuivel_a_pessoa: false,
        gravidade: "baixa",
        data_ocorrencia: 1,
        descricao: "Rotina",
        registrado_por: adminId,
        criado_em: 1,
      });
      const photoId = await ctx.db.insert("occurrence_photos", {
        organization_id: organizationId,
        occurrence_id: occurrenceId,
        occurrence_type_id: typeId,
        storage_id: storageId,
        criado_em: 1,
      });
      await ctx.db.delete(occurrenceId);
      await ctx.db.delete(dogId);
      return photoId;
    };
    const { a, b } = await seedTwoOrganizations(t, populate);
    const { a: missingOwner } = await seedTwoOrganizations(t, populate);
    const path = (id: string) => `/files?kind=${kind}&id=${encodeURIComponent(id)}`;
    const missing = missingOwner.extra;
    await t.run((ctx) => ctx.db.delete(missing));

    const own = await asUser(t, a.adminId, (client) => client.fetch(path(a.extra)));
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe(
      kind === "private_file" ? "application/pdf" : "image/png",
    );
    expect((await own.arrayBuffer()).byteLength).toBeGreaterThan(0);
    await assertIsolationContract(t, {
      domain: `files.${kind}`,
      actor: a.adminId,
      ownTarget: a.extra,
      otherOrgTarget: b.extra,
      missingTarget: missing,
      targetId: (id) => id,
      probes: [
        {
          name: "GET /files",
          form: "does-not-open",
          call: async (client, id) => {
            const result = await snapshot(await client.fetch(path(id)));
            if (result.status !== 200)
              throw Object.assign(new Error("Arquivo não encontrado"), {
                data: result,
              });
            return result;
          },
        },
      ],
    });
    const denied = await asUser(t, a.adminId, async (client) =>
      snapshot(await client.fetch(path(b.extra))),
    );
    const absent = await asUser(t, a.adminId, async (client) =>
      snapshot(await client.fetch(path(missing))),
    );
    expect(denied.status).toBe(404);
    expect(denied).toEqual(absent);
    expect(await snapshot(await t.fetch(path(b.extra)))).toEqual(absent);
    await t.run((ctx) => ctx.storage.delete(storedFiles[0]));
    expect(
      await asUser(t, a.adminId, async (client) =>
        snapshot(await client.fetch(path(a.extra))),
      ),
    ).toEqual(absent);
  });
}

test("foto de perfil usa a rota protegida sem depender do animal na autorização", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const storageId = await storeTestImage(t);
  const dogId = await asUser(t, a.adminId, (client) =>
    client.mutation(api.dogs.create, {
      nome: "Rex",
      especie: "cao",
      sexo: "macho",
      porte: "medio",
      castrado: false,
      vacinas_em_dia: false,
      foto_perfil_storage_id: storageId,
    }),
  );
  const dog = await asUser(t, a.adminId, (client) =>
    client.query(api.dogs.get, { dogId, now: Date.now() }),
  );
  expect(dog?.foto_perfil_url).toMatch(/^\/files\?/);
  const path = dog!.foto_perfil_url!;
  await t.run((ctx) => ctx.db.delete(dogId));
  expect((await asUser(t, a.adminId, (client) => client.fetch(path))).status).toBe(200);
  expect((await asUser(t, b.adminId, (client) => client.fetch(path))).status).toBe(404);
});
