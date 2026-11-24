import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import { Organization } from "../../../domain/entities/Organization";
import type {
  OrganizationLookup,
  OrganizationService,
} from "../../../domain/services/OrganizationService";
import { OrganizationValidator } from "../../../domain/validation/OrganizationValidator";

const ORG_ID = "organizations_1" as Id<"organizations">;
const OTHER_ID = "organizations_2" as Id<"organizations">;

function lookup(found: {
  slug?: Id<"organizations">;
  cnpj?: Id<"organizations">;
}): OrganizationLookup {
  return {
    findIdBySlug: () => Promise.resolve(found.slug ?? null),
    findIdByCnpj: () => Promise.resolve(found.cnpj ?? null),
  };
}

function nextLink(): OrganizationService & {
  save: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
} {
  return {
    save: vi.fn(() => Promise.resolve(ORG_ID)),
    update: vi.fn(() => Promise.resolve()),
  };
}

const org = () =>
  Organization.create({
    nome: "ONG",
    cidade: "Alegrete",
    slug: "ong-ok",
    cnpj: "11222333000181",
  });

// O contrato da Cadeia de Responsabilidade entre camadas: o validator só
// entrega ao próximo elo (o repository, em produção) quando as regras passam.
describe("OrganizationValidator", () => {
  it("tudo passando: entrega ao próximo elo uma vez e devolve o que ele devolveu", async () => {
    const next = nextLink();
    const id = await new OrganizationValidator(lookup({}), next).save(org());
    expect(next.save).toHaveBeenCalledTimes(1);
    expect(id).toBe(ORG_ID);
  });

  it("slug repetido: lança conflito e não chama o próximo elo", async () => {
    const next = nextLink();
    await expect(
      new OrganizationValidator(lookup({ slug: OTHER_ID }), next).save(org()),
    ).rejects.toThrow("Já existe uma ONG com este slug.");
    expect(next.save).not.toHaveBeenCalled();
  });

  it("CNPJ repetido: lança conflito e não chama o próximo elo", async () => {
    const next = nextLink();
    await expect(
      new OrganizationValidator(lookup({ cnpj: OTHER_ID }), next).save(org()),
    ).rejects.toThrow("Já existe uma ONG com este CNPJ.");
    expect(next.save).not.toHaveBeenCalled();
  });

  it("na edição, a própria ONG não conta como duplicata", async () => {
    const next = nextLink();
    await new OrganizationValidator(
      lookup({ slug: ORG_ID, cnpj: ORG_ID }),
      next,
    ).update(ORG_ID, org());
    expect(next.update).toHaveBeenCalledTimes(1);
  });
});
