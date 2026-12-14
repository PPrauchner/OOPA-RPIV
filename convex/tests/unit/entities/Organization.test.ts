import { describe, expect, it } from "vitest";

import { BrandColor, Cnpj, Slug } from "../../../domain/valueObjects";
import { Organization, type OrganizationDocument } from "../../../domain/entities/Organization";
import { Cep, Email, Phone } from "../../../domain/valueObjects";
import {
  OrganizationProfile,
  type OrganizationProfileDocument,
} from "../../../domain/entities/OrganizationProfile";

describe("Entidade Organization e Value Objects (Cnpj, Slug, BrandColor)", () => {
  describe("Cnpj", () => {
    const validCnpj = "11222333000181";
    const formattedCnpj = "11.222.333/0001-81";

    it("normaliza e formata CNPJ válido", () => {
      const cnpj = Cnpj.create(formattedCnpj);
      expect(cnpj.value).toBe(validCnpj);
      expect(cnpj.formatted()).toBe(formattedCnpj);
    });

    it("recusa dígitos verificadores inválidos", () => {
      expect(Cnpj.validate("11222333000182")).toBe(Cnpj.MESSAGE);
      expect(() => Cnpj.create("11222333000182")).toThrow(Cnpj.MESSAGE);
    });

    it("recusa CNPJ com dígitos repetidos", () => {
      expect(Cnpj.validate("11111111111111")).toBe(Cnpj.MESSAGE);
    });

    it("recusa tamanho diferente de 14 dígitos", () => {
      expect(Cnpj.validate("1122233300018")).toBe(Cnpj.MESSAGE);
    });

    it("compara igualdade", () => {
      const a = Cnpj.create(formattedCnpj);
      const b = Cnpj.create(validCnpj);
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Slug", () => {
    it("valida e normaliza slug minúsculo", () => {
      const slug = Slug.create("  Ong-Esperanca-2026  ");
      expect(slug.value).toBe("ong-esperanca-2026");
      expect(slug.formatted()).toBe("ong-esperanca-2026");
    });

    it("recusa slug menor que 3 caracteres ou maior que 40", () => {
      expect(Slug.validate("ab")).toBe(Slug.MESSAGE);
      expect(Slug.validate("a".repeat(41))).toBe(Slug.MESSAGE);
    });

    it("recusa slug com hífens no início ou no fim", () => {
      expect(Slug.validate("-ong-teste")).toBe(Slug.MESSAGE);
      expect(Slug.validate("ong-teste-")).toBe(Slug.MESSAGE);
    });

    it("recusa caracteres especiais além de hífen", () => {
      expect(Slug.validate("ong_teste")).toBe(Slug.MESSAGE);
      expect(Slug.validate("ong.teste")).toBe(Slug.MESSAGE);
    });

    it("compara igualdade", () => {
      const a = Slug.create("ong-amiga");
      const b = Slug.create("ONG-AMIGA");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("BrandColor", () => {
    it("normaliza hexadecimal para minúsculas", () => {
      const color = BrandColor.create("#A8651F");
      expect(color.value).toBe("#a8651f");
      expect(color.formatted()).toBe("#a8651f");
    });

    it("recusa formato sem hash ou com tamanho diferente de 6 dígitos hex", () => {
      expect(BrandColor.validate("a8651f")).toBe(BrandColor.BRAND_MESSAGE);
      expect(BrandColor.validate("#fff")).toBe(BrandColor.BRAND_MESSAGE);
      expect(BrandColor.validate("#gggggg")).toBe(BrandColor.BRAND_MESSAGE);
    });

    it("retorna mensagem de superfície quando especificado", () => {
      expect(BrandColor.validate("invalido", "surface")).toBe(
        BrandColor.SURFACE_MESSAGE,
      );
    });

    it("compara igualdade", () => {
      const a = BrandColor.create("#1f5ca8");
      const b = BrandColor.create("#1F5CA8");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Organization", () => {
    const sampleOrgDoc: OrganizationDocument = {
      nome: "ONG Amigos dos Bichos",
      slug: "amigos-dos-bichos",
      cidade: "Alegrete",
      situacao: "ativa",
      cnpj: "11222333000181",
      telefone: "(51) 3333-4444",
      email: "contato@amigos.org",
    };

    it("ida e volta fromDocument → toDocument sem perda", () => {
      const org = Organization.fromDocument(sampleOrgDoc);

      expect(org.nome).toBe("ONG Amigos dos Bichos");
      expect(org.slug.value).toBe("amigos-dos-bichos");
      expect(org.cnpj?.formatted()).toBe("11.222.333/0001-81");
      expect(org.toDocument()).toEqual(sampleOrgDoc);
    });

    it("create normaliza slug e CNPJ, guarda contato como digitado e nasce ativa", () => {
      const org = Organization.create({
        nome: "  ONG Esperança ",
        cidade: " Alegrete ",
        slug: " ONG-Esperanca ",
        cnpj: "11.222.333/0001-81",
        telefone: " (55) 99999-0000 ",
        email: " Contato@Ong.org ",
      });

      expect(org.toDocument()).toEqual({
        nome: "ONG Esperança",
        cidade: "Alegrete",
        slug: "ong-esperanca",
        cnpj: "11222333000181",
        telefone: "(55) 99999-0000",
        email: "Contato@Ong.org",
        situacao: "ativa",
      });
    });

    it("create recusa presença e formato na ordem de antes: nome, cidade, slug, CNPJ, telefone, e-mail", () => {
      const base = { nome: "ONG", cidade: "Alegrete", slug: "ong-ok" };
      expect(() => Organization.create({ ...base, nome: "A", slug: "x" })).toThrow(
        "Nome da organização deve ter no mínimo 2 caracteres.",
      );
      expect(() => Organization.create({ ...base, cidade: " ", slug: "x" })).toThrow(
        "Cidade é obrigatória.",
      );
      expect(() => Organization.create({ ...base, slug: "x", cnpj: "1" })).toThrow(Slug.MESSAGE);
      expect(() => Organization.create({ ...base, cnpj: "11111111111111" })).toThrow(Cnpj.MESSAGE);
      expect(() => Organization.create({ ...base, telefone: "123" })).toThrow(Phone.MESSAGE);
      expect(() => Organization.create({ ...base, email: "sem-arroba" })).toThrow(Email.MESSAGE);
    });

    it("fromDocument não revalida: uma ONG antiga com slug fora da regra atual continua legível", () => {
      const legada = Organization.fromDocument({ ...sampleOrgDoc, slug: "ONG_Antiga" });
      expect(legada.slug.value).toBe("ONG_Antiga");
      expect(legada.isOperational()).toBe(true);
    });

    it("suspende e reativa, recusando repetir a situação atual", () => {
      const org = Organization.fromDocument(sampleOrgDoc);

      org.suspend();
      expect(org.situacao).toBe("suspensa");
      expect(org.isOperational()).toBe(false);
      expect(() => org.suspend()).toThrow("A organização já está suspensa.");

      org.reactivate();
      expect(org.isOperational()).toBe(true);
      expect(() => org.reactivate()).toThrow("A organização já está ativa.");
    });

    it("altera a ficha pela raiz: ONG sem ficha passa a ter, e ficha inválida não substitui a atual", () => {
      const org = Organization.fromDocument(sampleOrgDoc);
      expect(org.profile).toBeUndefined();

      org.updateProfile({ razao_social: "  Associação Amigos  ", cnpj: "11.222.333/0001-81" });
      expect(org.profile?.razaoSocial).toBe("Associação Amigos");
      expect(org.profile?.cnpj.value).toBe("11222333000181");

      expect(() => org.updateProfile({ razao_social: " ", cnpj: "11222333000181" })).toThrow(
        "Razão social obrigatória.",
      );
      expect(org.profile?.razaoSocial).toBe("Associação Amigos");
    });
  });

  describe("OrganizationProfile", () => {
    const sampleProfileDoc: OrganizationProfileDocument = {
      razao_social: "Associação Amigos dos Bichos",
      nome_fantasia: "Amigos dos Bichos",
      cnpj: "11222333000181",
      inscricao_estadual: undefined,
      endereco_logradouro: "Rua Central",
      endereco_numero: "100",
      endereco_complemento: undefined,
      endereco_cep: "97500-000",
      bairro_id: undefined,
      telefone: "(55) 3421-0000",
      email: "contato@amigos.org",
      logo_storage_id: undefined,
      cor_marca: "#a8651f",
      cor_superficie: "#1f5ca8",
    };

    it("ida e volta fromDocument → toDocument sem perda, com todas as chaves", () => {
      expect(OrganizationProfile.fromDocument(sampleProfileDoc).toDocument()).toEqual(
        sampleProfileDoc,
      );
    });

    it("create normaliza CNPJ e cores e recusa na ordem de antes", () => {
      const profile = OrganizationProfile.create({
        razao_social: " Associação ",
        cnpj: "11.222.333/0001-81",
        cor_marca: "#A8651F",
      });
      expect(profile.cnpj.value).toBe("11222333000181");
      expect(profile.corMarca?.value).toBe("#a8651f");
      expect(profile.corSuperficie).toBeUndefined();

      const base = { razao_social: "Associação", cnpj: "11222333000181" };
      expect(() => OrganizationProfile.create({ ...base, razao_social: " " })).toThrow(
        "Razão social obrigatória.",
      );
      expect(() => OrganizationProfile.create({ ...base, cnpj: " " })).toThrow(Cnpj.MESSAGE);
      expect(() => OrganizationProfile.create({ ...base, cor_marca: "#fff" })).toThrow(
        BrandColor.BRAND_MESSAGE,
      );
      expect(() => OrganizationProfile.create({ ...base, cor_superficie: "x" })).toThrow(
        BrandColor.SURFACE_MESSAGE,
      );
      expect(() => OrganizationProfile.create({ ...base, endereco_cep: "123" })).toThrow(
        Cep.MESSAGE,
      );
    });

    it("nome exibido é o fantasia, ou o da plataforma quando não há", () => {
      expect(OrganizationProfile.fromDocument(sampleProfileDoc).displayName("ONG")).toBe(
        "Amigos dos Bichos",
      );
      expect(
        OrganizationProfile.fromDocument({ ...sampleProfileDoc, nome_fantasia: undefined }).displayName(
          "ONG",
        ),
      ).toBe("ONG");
    });
  });
});
