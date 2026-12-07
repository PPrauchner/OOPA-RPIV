import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { ValidationException } from "../../errors";
import { Bairro } from "../entities/Bairro";
import { Organization } from "../entities/Organization";
import { OrganizationProfile } from "../entities/OrganizationProfile";
import type { BairroLookup } from "../services/BairroLookup";
import type { OrganizationProfileService } from "../services/OrganizationProfileService";
import type { OrganizationLookup, OrganizationService } from "../services/OrganizationService";
import { OrganizationProfileValidator } from "./OrganizationProfileValidator";
import { OrganizationValidator } from "./OrganizationValidator";

const ORG_ID = "organizations_1" as Id<"organizations">;
const OTHER_ID = "organizations_2" as Id<"organizations">;
const BAIRRO_ID = "bairros_1" as Id<"bairros">;
const SETTINGS_ID = "organization_settings_1" as Id<"organization_settings">;
const USER_ID = "users_1" as Id<"users">;

function lookup(found: { slug?: Id<"organizations">; cnpj?: Id<"organizations"> }): OrganizationLookup {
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
  Organization.create({ nome: "ONG", cidade: "Alegrete", slug: "ong-ok", cnpj: "11222333000181" });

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
    await new OrganizationValidator(lookup({ slug: ORG_ID, cnpj: ORG_ID }), next).update(
      ORG_ID,
      org(),
    );
    expect(next.update).toHaveBeenCalledTimes(1);
  });

  it("slug e CNPJ repetidos juntos: devolve os dois erros em ValidationException sem chamar o próximo elo", async () => {
    const next = nextLink();
    let caught: unknown;
    try {
      await new OrganizationValidator(
        lookup({ slug: OTHER_ID, cnpj: OTHER_ID }),
        next,
      ).save(org());
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ValidationException);
    const err = caught as ValidationException;
    expect(err.errors).toEqual([
      {
        field: "slug",
        code: "SLUG_DUPLICADO",
        message: "Já existe uma ONG com este slug.",
      },
      {
        field: "cnpj",
        code: "CNPJ_DUPLICADO",
        message: "Já existe uma ONG com este CNPJ.",
      },
    ]);
    expect(next.save).not.toHaveBeenCalled();
  });
});

describe("OrganizationProfileValidator", () => {
  const activeBairro = Bairro.fromDocument({ nome: "Centro", ativo: true }, BAIRRO_ID);
  const profileWithBairro = () =>
    OrganizationProfile.create({
      razao_social: "Associação Amigos",
      cnpj: "11222333000181",
      bairro: activeBairro,
    });

  function bairroLookup(ativo: boolean): BairroLookup {
    return {
      findById: () => Promise.resolve(null),
      isActive: () => Promise.resolve(ativo),
    };
  }

  function nextProfileLink(): OrganizationProfileService & { save: ReturnType<typeof vi.fn> } {
    return {
      save: vi.fn(() => Promise.resolve(SETTINGS_ID)),
    };
  }

  it("CNPJ de outra ONG + bairro inativo: devolve os dois erros numa única ValidationException", async () => {
    const next = nextProfileLink();
    let caught: unknown;
    try {
      await new OrganizationProfileValidator(
        {
          organizations: lookup({ cnpj: OTHER_ID }),
          bairros: bairroLookup(false),
        },
        next,
      ).save(ORG_ID, profileWithBairro(), USER_ID);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ValidationException);
    const err = caught as ValidationException;
    expect(err.errors).toEqual([
      {
        field: "cnpj",
        code: "CNPJ_DUPLICADO",
        message: "Já existe uma ONG com este CNPJ.",
      },
      {
        field: "bairro",
        code: "BAIRRO_INATIVO",
        message: "Bairro inválido ou inativo.",
      },
    ]);
    expect(next.save).not.toHaveBeenCalled();
  });
});
