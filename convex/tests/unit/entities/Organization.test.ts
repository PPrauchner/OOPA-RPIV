import { describe, expect, it } from "vitest";

import { BrandColor, Cnpj, Slug } from "../../../domain/valueObjects";
import { Organization, type OrganizationDocument } from "../../../domain/entities/Organization";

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
      telefone: "5133334444",
      email: "contato@amigos.org",
      endereco_logradouro: "Rua Central",
      endereco_numero: "100",
      endereco_cep: "97500000",
      cor_marca: "#a8651f",
      cor_superficie: "#1f5ca8",
    };

    it("converte documento para entidade e de volta para documento", () => {
      const org = Organization.fromDocument(sampleOrgDoc);

      expect(org.nome).toBe("ONG Amigos dos Bichos");
      expect(org.slug.value).toBe("amigos-dos-bichos");
      expect(org.cnpj?.formatted()).toBe("11.222.333/0001-81");
      expect(org.corMarca?.value).toBe("#a8651f");
      expect(org.corSuperficie?.value).toBe("#1f5ca8");

      expect(org.toDocument()).toEqual(sampleOrgDoc);
    });

    it("gerencia suspensão e reativação", () => {
      const org = Organization.fromDocument(sampleOrgDoc);

      expect(org.isOperational()).toBe(true);

      org.suspend();
      expect(org.isOperational()).toBe(false);
      expect(org.situacao).toBe("suspensa");

      org.reactivate();
      expect(org.isOperational()).toBe(true);
      expect(org.situacao).toBe("ativa");
    });
  });
});
