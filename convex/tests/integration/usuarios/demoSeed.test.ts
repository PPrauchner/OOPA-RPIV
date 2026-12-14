import { defineTestModules } from "../../support/testModules";

import { convexTest, type TestConvex } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, internal } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import {
  DEMO_ACCOUNTS,
  DEMO_PLATFORM_ADMIN_EMAIL,
  DEMO_PRESENTER_EMAIL,
  DEMO_PRESENTER_PELOTAS_PROFILE,
  DEMO_SHARED_CPF,
  demoProfilePermissions,
} from "../../../demoSeedData";
import { E2E_ORGANIZATIONS } from "../../../e2eAccount";
import schema from "../../../schema";
import { asUser, ensureOrganization } from "../../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const PASSWORD = "senha-da-demo-1";

async function organizationIdBySlug(
  t: TestConvex<typeof schema>,
  slug: string,
): Promise<Id<"organizations">> {
  const id = await t.run(
    async (ctx) =>
      (
        await ctx.db
          .query("organizations")
          .withIndex("by_slug", (q) => q.eq("slug", slug))
          .unique()
      )?._id,
  );
  expect(id).toBeDefined();
  return id!;
}

/**
 * O estado da demo em números: quantas linhas cada tabela de ONG tem em cada
 * ONG `demo-*`, e quantas contas `@demo.oopa` existem.
 */
async function demoCensus(t: TestConvex<typeof schema>) {
  return await t.run(async (ctx) => {
    const census: Record<string, number> = {};
    const organizations = await ctx.db.query("organizations").collect();
    for (const organization of organizations.filter((item) =>
      item.slug.startsWith("demo-"),
    )) {
      for (const table of [
        "memberships",
        "user_invites",
        "dogs",
        "people",
        "occurrences",
        "person_dog_history",
        "audit_logs",
      ] as const) {
        const rows = (await ctx.db.query(table).collect()).filter(
          (row) => row.organization_id === organization._id,
        );
        census[`${organization.slug}:${table}`] = rows.length;
      }
    }
    const users = await ctx.db.query("users").collect();
    census.users = users.filter((user) => user.email?.endsWith("@demo.oopa")).length;
    return census;
  });
}

async function demoUserId(
  t: TestConvex<typeof schema>,
  email: string,
): Promise<Id<"users">> {
  const userId = await t.query(internal.bootstrap.getUserByEmail, { email });
  expect(userId).not.toBeNull();
  return userId!;
}

// Cada teste recria a demo inteira — cinco ONGs, centenas de escritas e as
// credenciais do Convex Auth. Sozinho leva poucos segundos; na suíte completa,
// com cobertura e os outros arquivos disputando a máquina, passou dos 15 s do
// padrão do projeto.
describe(
  "seed de demonstração do multi-tenant (issue #128)",
  { timeout: 60_000 },
  () => {
    beforeEach(() => {
      vi.stubEnv("DEMO_SEED_ENABLED", "true");
    });
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("não roda em deployment sem o seed ligado, e não escreve nada", async () => {
      vi.stubEnv("DEMO_SEED_ENABLED", undefined);
      const t = convexTest(schema, modules);

      await expect(
        t.action(internal.demoSeed.reset, { password: PASSWORD }),
      ).rejects.toThrow("DEMO_SEED_ENABLED");

      await t.run(async (ctx) => {
        expect(await ctx.db.query("organizations").collect()).toEqual([]);
        expect(await ctx.db.query("users").collect()).toEqual([]);
      });
    });

    it("cria as cinco ONGs da demo, nos estados e com as marcas do roteiro", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const state = await t.run(async (ctx) => {
        const organizations = await ctx.db.query("organizations").collect();
        return await Promise.all(
          organizations.map(async (organization) => {
            const settings = await ctx.db
              .query("organization_settings")
              .withIndex("by_organization", (q) =>
                q.eq("organization_id", organization._id),
              )
              .unique();
            return {
              slug: organization.slug,
              situacao: organization.situacao,
              corMarca: settings?.cor_marca,
            };
          }),
        );
      });
      expect(state.sort((a, b) => a.slug.localeCompare(b.slug))).toEqual([
        { slug: "demo-bage", situacao: "ativa", corMarca: "#b8732e" },
        { slug: "demo-cangucu", situacao: "ativa", corMarca: undefined },
        { slug: "demo-pelotas", situacao: "ativa", corMarca: "#2f7d4f" },
        { slug: "demo-riogrande", situacao: "suspensa", corMarca: undefined },
        { slug: "demo-santamaria", situacao: "ativa", corMarca: "#2f63a8" },
      ]);
    });

    it("o administrador da plataforma não tem vínculo com ONG nenhuma", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const userId = await demoUserId(t, DEMO_PLATFORM_ADMIN_EMAIL);
      await t.run(async (ctx) => {
        expect((await ctx.db.get("users", userId))?.platform_admin).toBe(true);
        const memberships = await ctx.db
          .query("memberships")
          .withIndex("by_user", (q) => q.eq("user_id", userId))
          .collect();
        expect(memberships).toEqual([]);
      });
    });

    it("em Pelotas o apresentador gere a ONG, mas não cadastra animal", () => {
      const pelotas = demoProfilePermissions(DEMO_PRESENTER_PELOTAS_PROFILE.nome);

      expect(pelotas).toContain("dogs.read");
      expect(pelotas).not.toContain("dogs.create");
      expect(pelotas).toEqual(
        expect.arrayContaining(["users.invite", "bairros.manage", "templates.manage"]),
      );
    });

    it("o apresentador tem os vínculos do roteiro, e só Bagé e Pelotas entram na ONG ativa", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const userId = await demoUserId(t, DEMO_PRESENTER_EMAIL);
      const vinculos = await t.run(async (ctx) => {
        const memberships = await ctx.db
          .query("memberships")
          .withIndex("by_user", (q) => q.eq("user_id", userId))
          .collect();
        return await Promise.all(
          memberships.map(async (membership) => ({
            slug: (await ctx.db.get("organizations", membership.organization_id))?.slug,
            aceite: membership.aceite,
            permissions: [...membership.permissions].sort(),
          })),
        );
      });
      expect(vinculos.sort((a, b) => a.slug!.localeCompare(b.slug!))).toEqual([
        {
          slug: "demo-bage",
          aceite: "aceito",
          permissions: demoProfilePermissions("Administrador ONG").sort(),
        },
        {
          slug: "demo-cangucu",
          aceite: "pendente",
          permissions: demoProfilePermissions("Administrador ONG").sort(),
        },
        {
          slug: "demo-pelotas",
          aceite: "aceito",
          permissions: demoProfilePermissions(DEMO_PRESENTER_PELOTAS_PROFILE.nome).sort(),
        },
        {
          slug: "demo-riogrande",
          aceite: "aceito",
          permissions: demoProfilePermissions("Administrador ONG").sort(),
        },
      ]);

      await asUser(t, userId, async (client) => {
        const organizations = await client.query(api.users.myOrganizations, {});
        expect(organizations.map((organization) => organization.slug)).toEqual([
          "demo-pelotas",
          "demo-bage",
        ]);
        const active = await client.query(api.users.activeOrganization, {});
        expect(active?.slug).toBe("demo-bage");
      });
    });

    it("Bagé tem animais nos seis status e uma pessoa em cada alerta", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const userId = await demoUserId(t, DEMO_PRESENTER_EMAIL);
      await asUser(t, userId, async (client) => {
        const dogs = await client.query(api.dogs.list, {
          paginationOpts: { numItems: 50, cursor: null },
          now: Date.now(),
        });
        expect(new Set(dogs.page.map((dog) => dog.status_atual))).toEqual(
          new Set([
            "na_ong",
            "adotado",
            "desaparecido",
            "falecido",
            "transferido",
            "comunitario",
          ]),
        );
        expect(new Set(dogs.page.map((dog) => dog.especie))).toEqual(
          new Set(["cao", "gato"]),
        );

        const people = await client.query(api.people.list, {
          paginationOpts: { numItems: 50, cursor: null },
        });
        const alerts = people.page.map((person) => person.alert_level).sort();
        expect(alerts.filter((level) => level === "red")).toHaveLength(1);
        expect(alerts.filter((level) => level === "yellow")).toHaveLength(1);
      });
    });

    it("Bagé cobre todos os status, com tutor atual e histórico de posse coerentes", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const bage = await organizationIdBySlug(t, "demo-bage");
      await t.run(async (ctx) => {
        const statusesOf = (rows: { status: string }[]) =>
          new Set(rows.map((row) => row.status));
        expect(
          statusesOf(
            await ctx.db
              .query("public_reports")
              .withIndex("by_organization_and_status", (q) =>
                q.eq("organization_id", bage),
              )
              .collect(),
          ),
        ).toEqual(new Set(["novo", "em_analise", "convertido", "arquivado"]));
        expect(
          statusesOf(
            await ctx.db
              .query("rescue_requests")
              .withIndex("by_organization_and_status", (q) =>
                q.eq("organization_id", bage),
              )
              .collect(),
          ),
        ).toEqual(new Set(["aberta", "em_atendimento", "concluida", "cancelada"]));
        expect(
          statusesOf(
            await ctx.db
              .query("service_appointments")
              .withIndex("by_organization_and_date", (q) =>
                q.eq("organization_id", bage),
              )
              .collect(),
          ),
        ).toEqual(new Set(["agendado", "realizado", "cancelado"]));
        expect(
          statusesOf(
            await ctx.db
              .query("adoption_followups")
              .withIndex("by_organization_and_due", (q) =>
                q.eq("organization_id", bage),
              )
              .collect(),
          ),
        ).toEqual(new Set(["pendente", "concluido"]));

        const castrations = await ctx.db
          .query("castration_requests")
          .withIndex("by_organization_and_status", (q) => q.eq("organization_id", bage))
          .collect();
        expect(statusesOf(castrations)).toEqual(
          new Set([
            "aguardando",
            "agendada",
            "realizada",
            "cancelada",
            "nao_compareceu",
          ]),
        );
        expect(castrations.some((castration) => castration.dog_id === undefined)).toBe(
          true,
        );

        const records = await ctx.db
          .query("medical_records")
          .withIndex("by_organization_and_date", (q) => q.eq("organization_id", bage))
          .collect();
        expect(records).toHaveLength(2);

        const occurrences = await ctx.db
          .query("occurrences")
          .withIndex("by_organization_and_date", (q) => q.eq("organization_id", bage))
          .collect();
        const retificacoes = occurrences.filter(
          (occurrence) => occurrence.original_id !== undefined,
        );
        expect(retificacoes.length).toBeGreaterThan(0);
        // Como no `rectify`: a pessoa vem da original e a retificação nunca
        // acende alerta.
        for (const retificacao of retificacoes) {
          const original = occurrences.find(
            (occurrence) => occurrence._id === retificacao.original_id,
          );
          expect(retificacao.pessoa_id).toEqual(original?.pessoa_id);
          expect(retificacao.atribuivel_a_pessoa).toBe(false);
        }

        // O tutor atual de cada animal é o do histórico vigente, e só ele.
        const dogs = await ctx.db
          .query("dogs")
          .withIndex("by_organization", (q) => q.eq("organization_id", bage))
          .collect();
        for (const dog of dogs) {
          const history = await ctx.db
            .query("person_dog_history")
            .withIndex("by_organization_and_dog", (q) =>
              q.eq("organization_id", bage).eq("dog_id", dog._id),
            )
            .collect();
          const vigente = history.filter((entry) => entry.fim === undefined);
          expect(vigente.map((entry) => entry.pessoa_id)).toEqual(
            dog.pessoa_atual_id ? [dog.pessoa_atual_id] : [],
          );
        }
        const devolucoes = await ctx.db
          .query("person_dog_history")
          .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", bage))
          .collect();
        expect(devolucoes.some((entry) => entry.tipo_fim === "Devolução a ONG")).toBe(
          true,
        );
      });
    });

    it("rodar o reset duas vezes dá o mesmo estado, sem duplicar nada", async () => {
      const t = convexTest(schema, modules);
      await t.action(internal.demoSeed.reset, { password: PASSWORD });
      const primeiro = await demoCensus(t);
      const bage = await organizationIdBySlug(t, "demo-bage");

      // Resíduo do ensaio: a sexta ONG criada ao vivo pela plataforma.
      await t.run(async (ctx) =>
        ensureOrganization(ctx, {
          slug: "demo-ensaio",
          nome: "ONG do ensaio",
          cidade: "Bagé",
        }),
      );
      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      expect(await demoCensus(t)).toEqual(primeiro);
      expect(primeiro.users).toBe(DEMO_ACCOUNTS.length);
      // A tela de auditoria não abre vazia: o seed registra o que fez.
      expect(primeiro["demo-bage:audit_logs"]).toBeGreaterThan(0);
      expect(await organizationIdBySlug(t, "demo-bage")).toBe(bage);
    });

    it("não toca em ONG fora do recorte demo-*, nem nas de e2e", async () => {
      const t = convexTest(schema, modules);
      const alheias = await t.run(async (ctx) => {
        const ids = [
          await ensureOrganization(ctx, {
            slug: "oopa",
            nome: "ONG OOPA",
            cidade: "Bagé",
          }),
          await ensureOrganization(ctx, {
            slug: E2E_ORGANIZATIONS[0].slug,
            nome: E2E_ORGANIZATIONS[0].nome,
            cidade: "Bagé",
          }),
        ];
        for (const organizationId of ids) {
          await ctx.db.insert("dogs", {
            organization_id: organizationId,
            nome: "Caramelo de verdade",
            sexo: "macho",
            porte: "medio",
            castrado: false,
            vacinas_em_dia: false,
            status_atual: "na_ong",
            criado_em: Date.now(),
          });
        }
        return ids;
      });

      await t.action(internal.demoSeed.reset, { password: PASSWORD });
      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      await t.run(async (ctx) => {
        for (const organizationId of alheias) {
          expect(await ctx.db.get("organizations", organizationId)).not.toBeNull();
          const dogs = await ctx.db
            .query("dogs")
            .withIndex("by_organization", (q) =>
              q.eq("organization_id", organizationId),
            )
            .collect();
          expect(dogs.map((dog) => dog.nome)).toEqual(["Caramelo de verdade"]);
        }
      });
    });

    it("em Pelotas, nenhuma query de área de domínio devolve dado de Bagé", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const userId = await demoUserId(t, DEMO_PRESENTER_EMAIL);
      const pelotas = await organizationIdBySlug(t, "demo-pelotas");
      const bage = await organizationIdBySlug(t, "demo-bage");
      const bageDogs = await t.run(async (ctx) =>
        ctx.db
          .query("dogs")
          .withIndex("by_organization", (q) => q.eq("organization_id", bage))
          .collect(),
      );
      const bageMicrochip = bageDogs.find((dog) => dog.microchip)!.microchip!;

      await asUser(t, userId, async (client) => {
        await client.mutation(api.users.setActiveOrganization, {
          organizationId: pelotas,
        });

        const dogs = await client.query(api.dogs.list, {
          paginationOpts: { numItems: 50, cursor: null },
          now: Date.now(),
        });
        expect(dogs.page.length).toBeGreaterThan(0);
        const bageIds = new Set(bageDogs.map((dog) => dog._id));
        expect(dogs.page.filter((dog) => bageIds.has(dog._id))).toEqual([]);

        expect(
          await client.query(api.dogs.findByMicrochip, {
            microchip: bageMicrochip,
            now: Date.now(),
          }),
        ).toBeNull();
      });
    });

    it("o CPF que Bagé divide com Santa Maria devolve só o cadastro da ONG ativa", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });

      const userId = await demoUserId(t, DEMO_PRESENTER_EMAIL);
      const santaMaria = await organizationIdBySlug(t, "demo-santamaria");
      const cadastrosDeSantaMaria = await t.run(async (ctx) =>
        ctx.db
          .query("people")
          .withIndex("by_organization_and_cpf", (q) =>
            q.eq("organization_id", santaMaria).eq("cpf", DEMO_SHARED_CPF),
          )
          .collect(),
      );
      expect(cadastrosDeSantaMaria).toHaveLength(1);

      await asUser(t, userId, async (client) => {
        const people = await client.query(api.people.list, {
          paginationOpts: { numItems: 50, cursor: null },
          search: DEMO_SHARED_CPF,
        });
        expect(people.page).toHaveLength(1);
        expect(people.page[0]._id).not.toBe(cadastrosDeSantaMaria[0]._id);
      });
    });

    it("toda conta @demo.oopa entra com a senha do reset, sem credencial duplicada", async () => {
      const t = convexTest(schema, modules);

      await t.action(internal.demoSeed.reset, { password: PASSWORD });
      await t.action(internal.demoSeed.reset, { password: "outra-senha-da-demo" });

      await t.run(async (ctx) => {
        for (const { email } of DEMO_ACCOUNTS) {
          const accounts = await ctx.db
            .query("authAccounts")
            .withIndex("providerAndAccountId", (q) =>
              q.eq("provider", "password").eq("providerAccountId", email),
            )
            .collect();
          expect(accounts, email).toHaveLength(1);
          const user = await ctx.db
            .query("users")
            .withIndex("email", (q) => q.eq("email", email))
            .unique();
          expect(accounts[0].userId).toBe(user?._id);
        }
      });
    });
  },
);
