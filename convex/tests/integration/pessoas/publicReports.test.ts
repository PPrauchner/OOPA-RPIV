import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import { insertOrganization } from "../../../lib/organizations";
import {
  asUser,
  ensureSeeds,
  SECOND_TEST_ORGANIZATION_SLUG,
  seedAdmin,
  seedBairro,
  seedTwoOrganizations,
  seedUser,
  storeTestImage,
  TEST_ORGANIZATION_SLUG,
} from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

async function seedDog(t: ReturnType<typeof convexTest>, adminId: Id<"users">) {
  const storageId = await storeTestImage(t);
  return await asUser(t, adminId, async (client) =>
    client.mutation(api.dogs.create, {
      microchip: "333333333333333",
      nome: "Rex",
      especie: "cao",
      sexo: "macho",
      porte: "grande",
      castrado: true,
      vacinas_em_dia: true,
      foto_perfil_storage_id: storageId,
    }),
  );
}

test("create publica denuncia sem autenticacao e valida limites", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const bairroId = await seedBairro(t, "Centro");

  const reportId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    nome_denunciante: "Vizinho anônimo",
    contato: "(11) 99999-0000",
    tipo_denuncia: "maus_tratos",
    descricao: "Cão amarrado sem água há dias.",
    bairro_id: bairroId,
    local_descricao: "Esquina da rua principal",
    photo_storage_ids: [],
  });

  const report = await t.run(async (ctx) => ctx.db.get("public_reports", reportId));
  expect(report?.status).toBe("novo");
  expect(report?.nome_denunciante).toBe("Vizinho anônimo");

  await expect(
    t.mutation(api.publicReports.create, {
      slug: TEST_ORGANIZATION_SLUG,
      tipo_denuncia: "outro",
      descricao: "",
      photo_storage_ids: [],
    }),
  ).rejects.toThrow(/Descrição/i);

  const storageIds = await Promise.all(
    Array.from({ length: 6 }, () => storeTestImage(t)),
  );
  await expect(
    t.mutation(api.publicReports.create, {
      slug: TEST_ORGANIZATION_SLUG,
      tipo_denuncia: "outro",
      descricao: "Muitas fotos",
      photo_storage_ids: storageIds,
    }),
  ).rejects.toThrow(/no máximo/i);
});

test("createUploadUrl funciona sem autenticacao", async () => {
  const t = convexTest(schema, modules);
  const url = await t.mutation(api.publicReports.createUploadUrl, {});
  expect(typeof url).toBe("string");
  expect(url.length).toBeGreaterThan(0);
});

test("list exige public_reports.triage e filtra por status", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "public-reports-reader@ong.local",
    permissions: ["occurrences.read"],
  });

  const novoId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "abandono",
    descricao: "Filhotes abandonados no terreno baldio.",
    photo_storage_ids: [],
  });
  const outroId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "animal_ferido",
    descricao: "Cachorro ferido na avenida.",
    photo_storage_ids: [],
  });
  await asUser(t, adminId, async (client) =>
    client.mutation(api.publicReports.archive, { publicReportId: outroId }),
  );

  await expect(
    asUser(t, readerId, async (client) =>
      client.query(api.publicReports.list, {
        paginationOpts: { numItems: 10, cursor: null },
      }),
    ),
  ).rejects.toThrow();

  const asAdminAll = await asUser(t, adminId, async (client) =>
    client.query(api.publicReports.list, {
      paginationOpts: { numItems: 10, cursor: null },
    }),
  );
  expect(asAdminAll.page).toHaveLength(2);

  const asAdminNovo = await asUser(t, adminId, async (client) =>
    client.query(api.publicReports.list, {
      paginationOpts: { numItems: 10, cursor: null },
      status: "novo",
    }),
  );
  expect(asAdminNovo.page).toHaveLength(1);
  expect(asAdminNovo.page[0]?._id).toBe(novoId);
});

test("convertToOccurrence cria ocorrencia com dog_id opcional e marca denuncia convertida", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  const reportId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "maus_tratos",
    descricao: "Denúncia de maus-tratos recebida pelo portal.",
    photo_storage_ids: [storageId],
  });

  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.publicReports.convertToOccurrence, {
      publicReportId: reportId,
    }),
  );

  const occurrence = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(occurrence?.dog_id).toBeUndefined();
  expect(occurrence?.categoria).toBe("denuncia_externa");
  expect(occurrence?.photos).toHaveLength(1);

  const report = await t.run(async (ctx) => ctx.db.get("public_reports", reportId));
  expect(report?.status).toBe("convertido");
  expect(report?.occurrence_id_gerada).toBe(occurrenceId);

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.publicReports.convertToOccurrence, {
        publicReportId: reportId,
      }),
    ),
  ).rejects.toThrow(/já convertida/i);
});

test("convertToOccurrence aceita dogId e exige permissao", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogId = await seedDog(t, adminId);
  const readerId = await seedUser(t, {
    nome: "Sem triagem",
    email: "sem-triagem@ong.local",
    permissions: ["occurrences.read"],
  });

  const reportId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "animal_ferido",
    descricao: "Animal ferido identificado como Rex.",
    photo_storage_ids: [],
  });

  await expect(
    asUser(t, readerId, async (client) =>
      client.mutation(api.publicReports.convertToOccurrence, {
        publicReportId: reportId,
      }),
    ),
  ).rejects.toThrow();

  const occurrenceId = await asUser(t, adminId, async (client) =>
    client.mutation(api.publicReports.convertToOccurrence, {
      publicReportId: reportId,
      dogId,
    }),
  );

  const occurrence = await asUser(t, adminId, async (client) =>
    client.query(api.occurrences.get, { occurrenceId }),
  );
  expect(occurrence?.dog_id).toBe(dogId);
});

test("archive marca denuncia arquivada e bloqueia arquivar denuncia convertida", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const archivableId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "outro",
    descricao: "Denúncia sem relevância comprovada.",
    photo_storage_ids: [],
  });

  await asUser(t, adminId, async (client) =>
    client.mutation(api.publicReports.archive, { publicReportId: archivableId }),
  );
  const archived = await t.run(async (ctx) =>
    ctx.db.get("public_reports", archivableId),
  );
  expect(archived?.status).toBe("arquivado");

  const convertedId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "outro",
    descricao: "Denúncia que será convertida.",
    photo_storage_ids: [],
  });
  await asUser(t, adminId, async (client) =>
    client.mutation(api.publicReports.convertToOccurrence, {
      publicReportId: convertedId,
    }),
  );

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.publicReports.archive, { publicReportId: convertedId }),
    ),
  ).rejects.toThrow(/já convertida/i);
});

test("pendingCount conta apenas a fila de triagem e exige permissao", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const readerId = await seedUser(t, {
    nome: "Leitor sem triagem",
    email: "public-reports-count-reader@ong.local",
    permissions: ["occurrences.read"],
  });

  await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "abandono",
    descricao: "Filhotes abandonados na praça.",
    photo_storage_ids: [],
  });
  const arquivadaId = await t.mutation(api.publicReports.create, {
    slug: TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "outro",
    descricao: "Denúncia duplicada.",
    photo_storage_ids: [],
  });
  await asUser(t, adminId, async (client) =>
    client.mutation(api.publicReports.archive, { publicReportId: arquivadaId }),
  );

  await expect(
    asUser(t, readerId, async (client) =>
      client.query(api.publicReports.pendingCount, {}),
    ),
  ).rejects.toThrow();

  const count = await asUser(t, adminId, async (client) =>
    client.query(api.publicReports.pendingCount, {}),
  );
  expect(count).toBe(1);
});

test("triagem nao alcanca denuncia nem cao de outra ONG", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const dogDaCasa = await seedDog(t, adminId);

  const { reportForasteiro, dogForasteiro } = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const now = Date.now();
    const reportForasteiro = await ctx.db.insert("public_reports", {
      organization_id: vizinhaId,
      tipo_denuncia: "maus_tratos",
      descricao: "Denúncia da ONG vizinha.",
      status: "novo",
      fotos: [],
      criado_em: now,
    });
    const dogForasteiro = await ctx.db.insert("dogs", {
      organization_id: vizinhaId,
      nome: "Cão da vizinha",
      sexo: "macho",
      porte: "medio",
      castrado: false,
      vacinas_em_dia: false,
      status_atual: "na_ong",
      criado_em: now,
    });
    return { reportForasteiro, dogForasteiro };
  });

  await asUser(t, adminId, async (client) => {
    await expect(
      client.mutation(api.publicReports.convertToOccurrence, {
        publicReportId: reportForasteiro,
      }),
    ).rejects.toThrow(/não encontrad/i);

    await expect(
      client.mutation(api.publicReports.archive, {
        publicReportId: reportForasteiro,
      }),
    ).rejects.toThrow(/não encontrad/i);

    // Denuncia da propria ONG, mas apontada para um cao de outra.
    const reportDaCasa = await t.mutation(api.publicReports.create, {
      slug: TEST_ORGANIZATION_SLUG,
      tipo_denuncia: "maus_tratos",
      descricao: "Denúncia local.",
      photo_storage_ids: [],
    });
    await expect(
      client.mutation(api.publicReports.convertToOccurrence, {
        publicReportId: reportDaCasa,
        dogId: dogForasteiro,
      }),
    ).rejects.toThrow(/não encontrad/i);

    // O cao da propria ONG continua aceito.
    await client.mutation(api.publicReports.convertToOccurrence, {
      publicReportId: reportDaCasa,
      dogId: dogDaCasa,
    });
  });

  const forasteiro = await t.run(
    async (ctx) => await ctx.db.get("public_reports", reportForasteiro),
  );
  expect(forasteiro?.status).toBe("novo");
});

test("create grava denuncia na ONG do slug e recusa slug inexistente ou inativo", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const { vizinhaId } = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    return { vizinhaId };
  });

  // Grava na ONG do slug
  const reportVizinhaId = await t.mutation(api.publicReports.create, {
    slug: "ong-vizinha",
    tipo_denuncia: "maus_tratos",
    descricao: "Denúncia na vizinha.",
    photo_storage_ids: [],
  });
  const reportVizinha = await t.run(async (ctx) =>
    ctx.db.get("public_reports", reportVizinhaId),
  );
  expect(reportVizinha?.organization_id).toBe(vizinhaId);

  // Não aparece na triagem da ONG A
  const triagemA = await asUser(t, adminId, async (client) =>
    client.query(api.publicReports.list, {
      paginationOpts: { numItems: 10, cursor: null },
    }),
  );
  expect(triagemA.page.find((r) => r._id === reportVizinhaId)).toBeUndefined();

  // Rejeita slug inexistente
  await expect(
    t.mutation(api.publicReports.create, {
      slug: "slug-inexistente",
      tipo_denuncia: "outro",
      descricao: "Denúncia para lugar nenhum.",
      photo_storage_ids: [],
    }),
  ).rejects.toThrow(/Organização/i);

  // Rejeita ONG suspensa
  await t.run(async (ctx) => {
    await ctx.db.patch(vizinhaId, { situacao: "suspensa" });
  });
  await expect(
    t.mutation(api.publicReports.create, {
      slug: "ong-vizinha",
      tipo_denuncia: "outro",
      descricao: "Denúncia para ONG suspensa.",
      photo_storage_ids: [],
    }),
  ).rejects.toThrow(/Organização/i);
});

test("listPublicOptions de bairros resolve apenas os bairros da ONG do slug", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  await seedBairro(t, "Centro da OPAA");

  await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    await ctx.db.insert("bairros", {
      organization_id: vizinhaId,
      nome: "Bairro da Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
  });

  const bairrosOpaa = await t.query(api.bairros.listPublicOptions, {
    slug: TEST_ORGANIZATION_SLUG,
  });
  expect(bairrosOpaa.some((b) => b.nome === "Centro da OPAA")).toBe(true);
  expect(bairrosOpaa.some((b) => b.nome === "Bairro da Vizinha")).toBe(false);

  const bairrosVizinha = await t.query(api.bairros.listPublicOptions, {
    slug: "ong-vizinha",
  });
  expect(bairrosVizinha.some((b) => b.nome === "Centro da OPAA")).toBe(false);
  expect(bairrosVizinha.some((b) => b.nome === "Bairro da Vizinha")).toBe(true);
});

test("publicBrand resolve a marca sem autenticacao e exibe tema padrao quando sem personalizacao", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);

  const brand = await t.query(api.publicReports.publicBrand, {
    slug: TEST_ORGANIZATION_SLUG,
  });

  expect(brand).toEqual({
    nome_exibido: "ONG OOPA",
    logo_url: null,
    cor_marca: null,
  });
});

test("publicBrand exibe logo, nome fantasia e cor da ONG configurada sem expor dados privados", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const logoId = await storeTestImage(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "Associacao OOPA de Protecao Animal",
      nome_fantasia: "OOPA Oficial",
      cnpj: "11444777000161",
      cor_marca: "#1f6fa8",
      logo_storage_id: logoId,
      email: "contato-privado@ong.local",
      telefone: "5599999999",
    }),
  );

  const brand = await t.query(api.publicReports.publicBrand, {
    slug: TEST_ORGANIZATION_SLUG,
  });

  expect(brand).not.toBeNull();
  expect(brand?.nome_exibido).toBe("OOPA Oficial");
  expect(brand?.cor_marca).toBe("#1f6fa8");
  expect(brand?.logo_url).toBeTruthy();

  // Nenhum dado alem da identidade visual e do nome e exposto publicamente
  expect(Object.keys(brand!).sort()).toEqual(["cor_marca", "logo_url", "nome_exibido"]);
  expect((brand as Record<string, unknown> | null)?.cnpj).toBeUndefined();
  expect((brand as Record<string, unknown> | null)?.email).toBeUndefined();
  expect((brand as Record<string, unknown> | null)?.telefone).toBeUndefined();
  expect((brand as Record<string, unknown> | null)?.razao_social).toBeUndefined();
});

test("publicBrand isola a marca de cada ONG pelo respectivo slug", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const { a, b } = await seedTwoOrganizations(t);
  const logoA = await storeTestImage(t, 1);
  const logoB = await storeTestImage(t, 2);

  await asUser(t, a.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG Alfa",
      nome_fantasia: "Marca Alfa",
      cnpj: "11444777000161",
      cor_marca: "#a8651f",
      logo_storage_id: logoA,
    }),
  );

  await asUser(t, b.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG Beta",
      nome_fantasia: "Marca Beta",
      cnpj: "11222333000181",
      cor_marca: "#1f5ca8",
      logo_storage_id: logoB,
    }),
  );

  const brandA = await t.query(api.publicReports.publicBrand, {
    slug: TEST_ORGANIZATION_SLUG,
  });
  const brandB = await t.query(api.publicReports.publicBrand, {
    slug: SECOND_TEST_ORGANIZATION_SLUG,
  });

  expect(brandA?.nome_exibido).toBe("Marca Alfa");
  expect(brandA?.cor_marca).toBe("#a8651f");
  expect(brandB?.nome_exibido).toBe("Marca Beta");
  expect(brandB?.cor_marca).toBe("#1f5ca8");
  expect(brandA?.logo_url).not.toBe(brandB?.logo_url);
});

test("publicBrand retorna null para slug inexistente ou invalido", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);

  const brandInexistente = await t.query(api.publicReports.publicBrand, {
    slug: "ong-que-nao-existe",
  });
  expect(brandInexistente).toBeNull();

  const brandInvalido = await t.query(api.publicReports.publicBrand, {
    slug: "ab",
  });
  expect(brandInvalido).toBeNull();
});

test("portalStatus retorna active para ONG ativa com nome e nome_exibido", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);

  const status = await t.query(api.publicReports.portalStatus, {
    slug: TEST_ORGANIZATION_SLUG,
  });

  expect(status).toEqual({
    status: "active",
    nome: "ONG OOPA",
    nome_exibido: "ONG OOPA",
  });
});

test("portalStatus retorna suspended com nome e nome_exibido para ONG suspensa", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);

  await t.run(async (ctx) => {
    const orgId = await insertOrganization(ctx, {
      nome: "ONG Temporariamente Fechada",
      cidade: "Alegrete",
      slug: "ong-suspensa",
    });
    await ctx.db.patch(orgId, { situacao: "suspensa" });
  });

  const status = await t.query(api.publicReports.portalStatus, {
    slug: "ong-suspensa",
  });

  expect(status).toEqual({
    status: "suspended",
    nome: "ONG Temporariamente Fechada",
    nome_exibido: "ONG Temporariamente Fechada",
  });
});

test("portalStatus retorna not_found para slug inexistente ou formato invalido", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);

  const statusInexistente = await t.query(api.publicReports.portalStatus, {
    slug: "slug-que-nunca-existiu",
  });
  expect(statusInexistente).toEqual({ status: "not_found" });

  const statusInvalido = await t.query(api.publicReports.portalStatus, {
    slug: "ab",
  });
  expect(statusInvalido).toEqual({ status: "not_found" });

  const statusCaracteresInvalidos = await t.query(api.publicReports.portalStatus, {
    slug: "slug_invalido!",
  });
  expect(statusCaracteresInvalidos).toEqual({ status: "not_found" });
});
