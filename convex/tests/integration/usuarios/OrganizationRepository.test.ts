import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { Organization } from "../../../domain/entities/Organization";
import { OrganizationRepository } from "../../../repositories/OrganizationRepository";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const newOrganization = () =>
  Organization.create({
    nome: "Patinhas do Sul",
    cidade: "Pelotas",
    slug: "patinhas-do-sul",
    cnpj: "11.444.777/0001-61",
    email: "contato@patinhas.org",
    telefone: "53999990000",
  });

// Prova do mapeamento objeto-relacional (ADR 0005): o que o repository grava,
// ele lê de volta como o mesmo agregado.
describe("OrganizationRepository", () => {
  it("save → findById devolve a ONG equivalente, com a identidade que save devolveu", async () => {
    const t = convexTest(schema, modules);
    const organization = newOrganization();

    // `t.run` só devolve valores do Convex: a entidade é conferida aqui dentro.
    await t.run(async (ctx) => {
      const repository = new OrganizationRepository(ctx.db);
      const id = await repository.save(organization);
      const found = await repository.findById(id);

      expect(found).toBeInstanceOf(Organization);
      expect(found?.id).toBe(id);
      expect(found?.toDocument()).toEqual(organization.toDocument());
    });
  });

  it("criar ONG com ficha grava raiz e ficha numa operação, e findById devolve as duas", async () => {
    const t = convexTest(schema, modules);
    const organization = newOrganization();
    const profile = organization.updateProfile({
      razao_social: "Associação Patinhas do Sul",
      cnpj: "11.444.777/0001-61",
      cor_marca: "#A8651F",
    });

    await t.run(async (ctx) => {
      const repository = new OrganizationRepository(ctx.db);
      const id = await repository.save(organization);
      const found = await repository.findById(id);

      expect(found?.toDocument()).toEqual(organization.toDocument());
      expect(found?.profile?.toDocument()).toEqual(profile.toDocument());
    });
  });

  it("update grava a ficha alterada pela raiz e mantém a ONG", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      const repository = new OrganizationRepository(ctx.db);
      const id = await repository.save(newOrganization());
      const loaded = await repository.findById(id);
      if (!loaded) {
        throw new Error("ONG gravada não foi encontrada.");
      }
      const profile = loaded.updateProfile({
        razao_social: "Associação Patinhas do Sul",
        cnpj: "11444777000161",
      });
      await repository.update(loaded);

      const found = await repository.findById(id);
      expect(found?.profile?.toDocument()).toEqual(profile.toDocument());
      expect(found?.toDocument()).toEqual(newOrganization().toDocument());
    });
  });

  it("update grava só o que mudou: suspender a ONG não regrava a ficha", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      const repository = new OrganizationRepository(ctx.db);
      const organization = newOrganization();
      organization.updateProfile({ razao_social: "Associação Patinhas do Sul", cnpj: "11444777000161" });
      const id = await repository.save(organization);
      const before = await repository.findProfileSummary(id);

      const loaded = await repository.findById(id);
      if (!loaded) {
        throw new Error("ONG gravada não foi encontrada.");
      }
      loaded.suspend();
      await repository.update(loaded);

      expect((await repository.findById(id))?.situacao).toBe("suspensa");
      expect(await repository.findProfileSummary(id)).toEqual(before);
    });
  });

  it("carrega uma ONG antiga com slug fora do formato atual sem lançar", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      const id = await ctx.db.insert("organizations", {
        nome: "ONG Antiga",
        cidade: "Alegrete",
        slug: "ONG_Antiga",
        situacao: "ativa",
        criado_em: Date.now(),
      });

      const found = await new OrganizationRepository(ctx.db).findById(id);

      expect(found?.id).toBe(id);
      expect(found?.slug.value).toBe("ONG_Antiga");
    });
  });
});
