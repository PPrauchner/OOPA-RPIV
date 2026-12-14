import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../../_generated/api";
import { asUser, seedAdmin, seedPlatformAdmin } from "../../support/testHelpers";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const VALID_CNPJ = "11444777000161";
const FORMATTED_CNPJ = "11.444.777/0001-61";

test("administrador da plataforma lista organizações cadastradas", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Cadastra uma organização
  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "ONG Esperança Animal",
      cidade: "Porto Alegre",
      slug: "esperanca-animal",
      cnpj: FORMATTED_CNPJ,
    });
  });

  // Lista organizações
  const orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });

  expect(orgs.length).toBe(1);
  expect(orgs[0].nome).toBe("ONG Esperança Animal");
  expect(orgs[0].slug).toBe("esperanca-animal");
  expect(orgs[0].cidade).toBe("Porto Alegre");
  expect(orgs[0].cnpj).toBe(VALID_CNPJ);
  expect(orgs[0].situacao).toBe("ativa");
});

test("usuário comum de ONG não acessa o console e recebe forbidden (nunca lista vazia)", async () => {
  const t = convexTest(schema, modules);
  const ongAdminId = await seedAdmin(t);

  // Usuário de ONG tenta listar
  await expect(
    asUser(t, ongAdminId, async (client) => {
      await client.query(api.platform.listOrganizations, {});
    }),
  ).rejects.toThrow(/administradores da plataforma/i);

  // Usuário de ONG tenta cadastrar
  await expect(
    asUser(t, ongAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "Outra ONG",
        cidade: "Pelotas",
        slug: "outra-ong",
      });
    }),
  ).rejects.toThrow(/administradores da plataforma/i);
});

test("usuário não autenticado recebe erro ao tentar acessar o console", async () => {
  const t = convexTest(schema, modules);

  await expect(t.query(api.platform.listOrganizations, {})).rejects.toThrow(/login/i);
});

test("cadastro recusa slug duplicado com erro de conflito", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "ONG Original",
      cidade: "Bagé",
      slug: "ong-teste",
    });
  });

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG Clonada",
        cidade: "Caxias",
        slug: "ong-teste",
      });
    }),
  ).rejects.toThrow(/slug/i);
});

test("cadastro recusa CNPJ duplicado com erro de conflito", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "Primeira ONG",
      cidade: "Bagé",
      slug: "primeira-ong",
      cnpj: VALID_CNPJ,
    });
  });

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "Segunda ONG",
        cidade: "Caxias",
        slug: "segunda-ong",
        cnpj: FORMATTED_CNPJ,
      });
    }),
  ).rejects.toThrow(/CNPJ/i);
});

test("cadastro recusa slug inválido", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG Inválida",
        cidade: "Bagé",
        slug: "Slug com espaços!",
      });
    }),
  ).rejects.toThrow(/slug/i);
});

test("cadastro recusa CNPJ inválido", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG Inválida",
        cidade: "Bagé",
        slug: "ong-valida",
        cnpj: "00000000000000",
      });
    }),
  ).rejects.toThrow(/CNPJ/i);
});

test("administrador da plataforma não possui vínculo e não consegue acessar dados de domínio da ONG", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Tenta acessar dados de domínio (ex: listagem de animais da ONG)
  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.query(api.dogs.list, {
        now: Date.now(),
        paginationOpts: { numItems: 10, cursor: null },
      });
    }),
  ).rejects.toThrow();
});

test("cadastro de organização provisiona tipos de ocorrência e modelos de permissão, deixando bairros vazios (RF37)", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const result = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "Associação Nova Esperança",
      cidade: "Santa Maria",
      slug: "nova-esperanca",
      cnpj: VALID_CNPJ,
    });
  });

  expect(result.organizationId).toBeDefined();
  expect(result.slug).toBe("nova-esperanca");

  await t.run(async (ctx) => {
    const orgId = result.organizationId;

    // Tipos de ocorrência devem ter os 16 padrões copiados para a nova ONG
    const occurrenceTypes = await ctx.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", orgId))
      .collect();
    expect(occurrenceTypes.length).toBe(16);
    expect(occurrenceTypes.every((ot) => ot.organization_id === orgId)).toBe(true);

    // Modelos de permissão devem ter os 5 templates copiados para a nova ONG
    const permissionTemplates = await ctx.db
      .query("permission_templates")
      .withIndex("by_organization", (q) => q.eq("organization_id", orgId))
      .collect();
    expect(permissionTemplates.length).toBe(5);
    expect(permissionTemplates.every((pt) => pt.organization_id === orgId)).toBe(true);

    // Bairros devem nascer vazios intencionalmente (RF37 / Issue #27)
    const bairros = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", orgId))
      .collect();
    expect(bairros.length).toBe(0);
  });
});

test("organizações diferentes recebem catálogos provisionados e isolados entre si", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const org1 = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "ONG Alfa",
      cidade: "Porto Alegre",
      slug: "ong-alfa",
    });
  });

  const org2 = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "ONG Beta",
      cidade: "Caxias do Sul",
      slug: "ong-beta",
    });
  });

  await t.run(async (ctx) => {
    const types1 = await ctx.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", org1.organizationId),
      )
      .collect();
    const types2 = await ctx.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", org2.organizationId),
      )
      .collect();

    expect(types1.length).toBe(16);
    expect(types2.length).toBe(16);

    // Nenhum tipo de ocorrência da ONG 1 pertence à ONG 2
    const ids1 = new Set(types1.map((t) => t._id));
    expect(types2.every((t) => !ids1.has(t._id))).toBe(true);

    // Bairros de ambas continuam vazios
    const bairros1 = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", org1.organizationId),
      )
      .collect();
    const bairros2 = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", org2.organizationId),
      )
      .collect();

    expect(bairros1.length).toBe(0);
    expect(bairros2.length).toBe(0);
  });
});

test("suspender muda situação para suspensa e reativar restaura para ativa", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.createOrganization, {
      nome: "ONG Suspensa",
      cidade: "Bagé",
      slug: "ong-suspensa",
    }),
  );

  // Verifica que começa ativa
  const before = await t.run(async (ctx) =>
    ctx.db.get("organizations", organizationId),
  );
  expect(before?.situacao).toBe("ativa");

  // Suspende
  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.suspendOrganization, { organizationId }),
  );
  const afterSuspend = await t.run(async (ctx) =>
    ctx.db.get("organizations", organizationId),
  );
  expect(afterSuspend?.situacao).toBe("suspensa");

  // Reativa
  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.reactivateOrganization, { organizationId }),
  );
  const afterReactivate = await t.run(async (ctx) =>
    ctx.db.get("organizations", organizationId),
  );
  expect(afterReactivate?.situacao).toBe("ativa");
});

test("suspender ONG já suspensa lança erro de validação", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.createOrganization, {
      nome: "ONG Duplo Suspend",
      cidade: "Bagé",
      slug: "ong-duplo-suspend",
    }),
  );

  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.suspendOrganization, { organizationId }),
  );

  await expect(
    asUser(t, platformAdminId, async (client) =>
      client.mutation(api.platform.suspendOrganization, { organizationId }),
    ),
  ).rejects.toThrow(/já está suspensa/i);
});

test("reativar ONG já ativa lança erro de validação", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.createOrganization, {
      nome: "ONG Duplo Reativar",
      cidade: "Bagé",
      slug: "ong-duplo-reativar",
    }),
  );

  await expect(
    asUser(t, platformAdminId, async (client) =>
      client.mutation(api.platform.reactivateOrganization, { organizationId }),
    ),
  ).rejects.toThrow(/já está ativa/i);
});

test("cadastro recusa formato inválido antes de consultar a unicidade", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await asUser(t, platformAdminId, async (client) => {
    await client.mutation(api.platform.createOrganization, {
      nome: "Primeira ONG",
      cidade: "Bagé",
      slug: "primeira-ong",
    });
  });

  // Slug repetido e CNPJ inválido: a cadeia acusa o formato, não o conflito.
  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "Outra ONG",
        cidade: "Bagé",
        slug: "primeira-ong",
        cnpj: "00000000000000",
      });
    }),
  ).rejects.toThrow(/CNPJ inválido/);
});

test("cadastro recusa e-mail de contato inválido", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.mutation(api.platform.createOrganization, {
        nome: "ONG",
        cidade: "Bagé",
        slug: "ong-email",
        email: "sem-arroba",
      });
    }),
  ).rejects.toThrow(/Email inválido/);
});

test("suspender e reativar funcionam em ONG gravada com slug e CNPJ fora da regra atual", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Linha legada, gravada direto no banco antes da regra de hoje.
  const organizationId = await t.run(async (ctx) =>
    ctx.db.insert("organizations", {
      nome: "ONG Legada",
      cidade: "Bagé",
      slug: "ONG Legada",
      cnpj: "123",
      situacao: "ativa",
      criado_em: Date.now(),
    }),
  );

  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.suspendOrganization, { organizationId }),
  );
  const afterSuspend = await t.run(async (ctx) =>
    ctx.db.get("organizations", organizationId),
  );
  expect(afterSuspend?.situacao).toBe("suspensa");

  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.reactivateOrganization, { organizationId }),
  );
  const afterReactivate = await t.run(async (ctx) =>
    ctx.db.get("organizations", organizationId),
  );
  expect(afterReactivate?.situacao).toBe("ativa");
});

test("suspender e reativar não conferem unicidade nem regravam a linha: ONG legada com CNPJ repetido", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Duas linhas legadas com o mesmo CNPJ, gravadas antes da regra de unicidade.
  const [organizationId] = await t.run(async (ctx) =>
    Promise.all(
      ["ONG Legada A", "ONG Legada B"].map((nome, index) =>
        ctx.db.insert("organizations", {
          nome,
          cidade: "Bagé",
          slug: `ong-legada-${index}`,
          cnpj: VALID_CNPJ,
          telefone: "51 3333 4444",
          situacao: "ativa",
          criado_em: Date.now(),
        }),
      ),
    ),
  );

  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.suspendOrganization, { organizationId }),
  );
  const afterSuspend = await t.run(async (ctx) => ctx.db.get("organizations", organizationId));
  expect(afterSuspend?.situacao).toBe("suspensa");
  // Só a situação muda: o resto da linha fica como estava.
  expect(afterSuspend?.telefone).toBe("51 3333 4444");

  await asUser(t, platformAdminId, async (client) =>
    client.mutation(api.platform.reactivateOrganization, { organizationId }),
  );
  const afterReactivate = await t.run(async (ctx) => ctx.db.get("organizations", organizationId));
  expect(afterReactivate?.situacao).toBe("ativa");
});
