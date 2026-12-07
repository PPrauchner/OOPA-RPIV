import { defineTestModules } from "../../support/testModules";

import { ConvexError } from "convex/values";
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import { insertMembership } from "../../../lib/memberships";
import { insertOrganization } from "../../../lib/organizations";
import {
  moduleMapToPermissions,
  SEED_PERMISSION_TEMPLATES,
} from "../../../permissions";
import {
  asUser,
  ensureSeeds,
  seedAdmin,
  seedBairro,
  seedPlatformAdmin,
  seedTwoOrganizations,
  seedUser,
  storeTestImage,
} from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const VALID_CNPJ = "11444777000161";
const OUTRO_CNPJ = "11222333000181";

/**
 * Coordenador de uma ONG recem-provisionada pela plataforma: a ONG existe, mas
 * ninguem preencheu a ficha cadastral ainda.
 */
async function seedProvisionedOrganization(t: ReturnType<typeof convexTest>) {
  const platformAdminId = await seedPlatformAdmin(t);
  const { organizationId } = await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.createOrganization, {
      nome: "Patinhas do Sul",
      cidade: "Pelotas",
      slug: "patinhas-do-sul",
      cnpj: "11.444.777/0001-61",
      email: "contato@patinhas.org",
      telefone: "53999990000",
    }),
  );
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      nome: "Coordenadora",
      name: "Coordenadora",
      email: "coordenadora@patinhas.org",
      organizacao: "Patinhas do Sul",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap),
    });
    return userId;
  });
}

test("sem ficha cadastral, get parte do que a plataforma preencheu no provisionamento", async () => {
  const t = convexTest(schema, modules);
  const coordenadoraId = await seedProvisionedOrganization(t);

  const settings = await asUser(t, coordenadoraId, async (client) =>
    client.query(api.organization.get, {}),
  );

  expect(settings).toMatchObject({
    _id: null,
    razao_social: "Patinhas do Sul",
    cnpj: VALID_CNPJ,
    email: "contato@patinhas.org",
    telefone: "53999990000",
    logo_url: null,
    cor_marca: null,
    cor_superficie: null,
  });
});

test("o ponto de partida do provisionamento e editavel pelo coordenador", async () => {
  const t = convexTest(schema, modules);
  const coordenadoraId = await seedProvisionedOrganization(t);

  await asUser(t, coordenadoraId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "Associacao Patinhas do Sul",
      cnpj: VALID_CNPJ,
      email: "secretaria@patinhas.org",
    }),
  );

  const settings = await asUser(t, coordenadoraId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(settings._id).not.toBeNull();
  expect(settings.razao_social).toBe("Associacao Patinhas do Sul");
  expect(settings.email).toBe("secretaria@patinhas.org");
});

test("update exige organization.manage", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const readerId = await seedUser(t, {
    nome: "Sem permissao",
    email: "sem-organization@ong.local",
    permissions: ["dogs.read"],
  });

  await expect(
    asUser(t, readerId, async (client) =>
      client.mutation(api.organization.update, {
        razao_social: "ONG OOPA",
        cnpj: VALID_CNPJ,
      }),
    ),
  ).rejects.toThrow();
});

test("update valida CNPJ invalido", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  await expect(
    asUser(t, adminId, async (client) =>
      client.mutation(api.organization.update, {
        razao_social: "ONG OOPA",
        cnpj: "11111111111111",
      }),
    ),
  ).rejects.toThrow(/CNPJ/i);
});

test("update cria a linha unica e get retorna dados enriquecidos", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const bairroId = await seedBairro(t, "Centro");

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA Proteção Animal",
      nome_fantasia: "OOPA",
      cnpj: VALID_CNPJ,
      bairro_id: bairroId,
      telefone: "5599999999",
      email: "contato@oopa.org",
    }),
  );

  const settings = await asUser(t, adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(settings?.razao_social).toBe("ONG OOPA Proteção Animal");
  expect(settings?.cnpj).toBe(VALID_CNPJ);
  expect(settings?.bairro_nome).toBe("Centro");

  const rows = await t.run(async (ctx) =>
    ctx.db.query("organization_settings").collect(),
  );
  expect(rows).toHaveLength(1);
});

test("update subsequente faz upsert (nao duplica linha) e aceita logo", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const storageId = await storeTestImage(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
    }),
  );

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA Atualizada",
      cnpj: VALID_CNPJ,
      logo_storage_id: storageId,
    }),
  );

  const rows = await t.run(async (ctx) =>
    ctx.db.query("organization_settings").collect(),
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]?.razao_social).toBe("ONG OOPA Atualizada");

  const settings = await asUser(t, adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(settings?.logo_url).toBeTruthy();
  expect(settings?.logo_storage_id).toBe(storageId);
});

test("a ficha cadastral e uma por ONG, e cada uma so enxerga a sua", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const vizinhaAdminId = await t.run(async (ctx) => {
    const organizationId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const userId = await ctx.db.insert("users", {
      nome: "Admin Vizinha",
      name: "Admin Vizinha",
      email: "admin@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: moduleMapToPermissions(SEED_PERMISSION_TEMPLATES[0].moduleMap),
    });
    return userId;
  });

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
    }),
  );
  await asUser(t, vizinhaAdminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG Vizinha",
      cnpj: OUTRO_CNPJ,
    }),
  );

  const rows = await t.run(async (ctx) =>
    ctx.db.query("organization_settings").collect(),
  );
  expect(rows).toHaveLength(2);

  const daOopa = await asUser(t, adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  const daVizinha = await asUser(t, vizinhaAdminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(daOopa?.razao_social).toBe("ONG OOPA");
  expect(daVizinha?.razao_social).toBe("ONG Vizinha");
});

test("update grava a cor de marca normalizada e get a devolve", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
      cor_marca: "#AB12CD",
    }),
  );

  const settings = await asUser(t, adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(settings?.cor_marca).toBe("#ab12cd");
});

test("update recusa cor de marca que nao e hexadecimal de seis digitos", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  for (const invalida of ["vermelho", "#12345", "ab12cd"]) {
    await expect(
      asUser(t, adminId, async (client) =>
        client.mutation(api.organization.update, {
          razao_social: "ONG OOPA",
          cnpj: VALID_CNPJ,
          cor_marca: invalida,
        }),
      ),
    ).rejects.toThrow(/cor de marca/i);
  }
});

test("ONG sem personalizacao devolve cor de marca nula", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
    }),
  );

  const settings = await asUser(t, adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(settings?.cor_marca).toBeNull();
});

test("trocar a cor de marca de uma ONG nao altera a da outra", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const { a, b } = await seedTwoOrganizations(t);

  await asUser(t, a.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG A",
      cnpj: VALID_CNPJ,
      cor_marca: "#a8651f",
    }),
  );
  await asUser(t, b.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG B",
      cnpj: OUTRO_CNPJ,
      cor_marca: "#1f5ca8",
    }),
  );

  await asUser(t, a.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG A",
      cnpj: VALID_CNPJ,
      cor_marca: "#2f7d3a",
    }),
  );

  const daA = await asUser(t, a.adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  const daB = await asUser(t, b.adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  expect(daA?.cor_marca).toBe("#2f7d3a");
  expect(daB?.cor_marca).toBe("#1f5ca8");
});

test("a marca e legivel por quem nao administra a ONG", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);
  const voluntarioId = await seedUser(t, {
    nome: "Voluntario",
    email: "voluntario-marca@ong.local",
    permissions: ["dogs.read"],
  });

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA Protecao Animal",
      nome_fantasia: "OOPA",
      cnpj: VALID_CNPJ,
      cor_marca: "#a8651f",
    }),
  );

  const marca = await asUser(t, voluntarioId, async (client) =>
    client.query(api.organization.brand, {}),
  );
  expect(marca.nome_exibido).toBe("OOPA");
  expect(marca.cor_marca).toBe("#a8651f");
});

test("ONG sem ficha cadastral cai no nome da organizacao e no tema padrao", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const marca = await asUser(t, adminId, async (client) =>
    client.query(api.organization.brand, {}),
  );
  expect(marca.nome_exibido).toBe("ONG OOPA");
  expect(marca.logo_url).toBeNull();
  expect(marca.cor_marca).toBeNull();
});

test("a marca que cada ONG recebe e a sua, logo inclusive", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const { a, b } = await seedTwoOrganizations(t);
  const logoA = await storeTestImage(t, 1);
  const logoB = await storeTestImage(t, 2);

  await asUser(t, a.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG A",
      nome_fantasia: "Marca A",
      cnpj: VALID_CNPJ,
      cor_marca: "#a8651f",
      logo_storage_id: logoA,
    }),
  );
  await asUser(t, b.adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG B",
      nome_fantasia: "Marca B",
      cnpj: OUTRO_CNPJ,
      cor_marca: "#1f5ca8",
      logo_storage_id: logoB,
    }),
  );

  const daA = await asUser(t, a.volunteerId, async (client) =>
    client.query(api.organization.brand, {}),
  );
  const daB = await asUser(t, b.volunteerId, async (client) =>
    client.query(api.organization.brand, {}),
  );

  expect(daA.nome_exibido).toBe("Marca A");
  expect(daA.cor_marca).toBe("#a8651f");
  expect(daB.nome_exibido).toBe("Marca B");
  expect(daB.cor_marca).toBe("#1f5ca8");
  expect(daA.logo_url).toBeTruthy();
  expect(daB.logo_url).toBeTruthy();
  expect(daA.logo_url).not.toBe(daB.logo_url);
});

test("update grava a cor de superficie normalizada, e get e brand a devolvem", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
      cor_marca: "#a8651f",
      cor_superficie: " #1F5CA8 ",
    }),
  );

  const settings = await asUser(t, adminId, async (client) =>
    client.query(api.organization.get, {}),
  );
  const marca = await asUser(t, adminId, async (client) =>
    client.query(api.organization.brand, {}),
  );
  expect(settings?.cor_superficie).toBe("#1f5ca8");
  expect(marca.cor_superficie).toBe("#1f5ca8");
});

test("update recusa cor de superficie que nao e hexadecimal de seis digitos", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  for (const invalida of ["azul", "#12345", "1f5ca8"]) {
    await expect(
      asUser(t, adminId, async (client) =>
        client.mutation(api.organization.update, {
          razao_social: "ONG OOPA",
          cnpj: VALID_CNPJ,
          cor_superficie: invalida,
        }),
      ),
    ).rejects.toThrow(/barra lateral/i);
  }
});

test("cor de superficie vazia volta a seguir a cor de marca", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
      cor_superficie: "#1f5ca8",
    }),
  );
  await asUser(t, adminId, async (client) =>
    client.mutation(api.organization.update, {
      razao_social: "ONG OOPA",
      cnpj: VALID_CNPJ,
      cor_superficie: "  ",
    }),
  );

  const marca = await asUser(t, adminId, async (client) =>
    client.query(api.organization.brand, {}),
  );
  expect(marca.cor_superficie).toBeNull();
});

test("update com vários campos inválidos devolve todos os erros e recusa bairro inativo com BAIRRO_INATIVO", async () => {
  const t = convexTest(schema, modules);
  await ensureSeeds(t);
  const adminId = await seedAdmin(t);

  const bairroInativoId = await t.run(async (ctx) => {
    const org = await ctx.db.query("organizations").first();
    if (!org) {
      throw new Error("ONG de seed não encontrada");
    }
    return await ctx.db.insert("bairros", {
      organization_id: org._id,
      nome: "Bairro Desativado",
      ativo: false,
      criado_em: Date.now(),
    });
  });

  let caughtMultiple: unknown;
  try {
    await asUser(t, adminId, async (client) =>
      client.mutation(api.organization.update, {
        razao_social: " ",
        cnpj: "11111111111111",
        cor_marca: "invalida",
        bairro_id: bairroInativoId,
      }),
    );
  } catch (error) {
    caughtMultiple = error;
  }

  expect(caughtMultiple).toBeInstanceOf(ConvexError);
  const multipleData = (
    caughtMultiple as ConvexError<{
      message: string;
      errors?: Array<{ field: string; code: string }>;
    }>
  ).data;
  expect(multipleData.errors).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "razao_social", code: "RAZAO_SOCIAL_OBRIGATORIA" }),
      expect.objectContaining({ field: "cnpj", code: "CNPJ_INVALIDO" }),
      expect.objectContaining({ field: "cor_marca", code: "COR_MARCA_INVALIDA" }),
    ]),
  );

  let caughtBairro: unknown;
  try {
    await asUser(t, adminId, async (client) =>
      client.mutation(api.organization.update, {
        razao_social: "ONG A",
        cnpj: VALID_CNPJ,
        bairro_id: bairroInativoId,
      }),
    );
  } catch (error) {
    caughtBairro = error;
  }

  expect(caughtBairro).toBeInstanceOf(ConvexError);
  const bairroData = (
    caughtBairro as ConvexError<{
      message: string;
      errors?: Array<{ field: string; code: string }>;
    }>
  ).data;
  expect(bairroData.errors).toEqual([
    expect.objectContaining({ field: "bairro", code: "BAIRRO_INATIVO" }),
  ]);
});
