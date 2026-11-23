/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { Organization } from "../domain/entities/Organization";
import schema from "../schema";
import { OrganizationRepository } from "./OrganizationRepository";

const modules = import.meta.glob("../**/*.ts");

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
