import { describe, expect, it } from "vitest";

import { Organization, type OrganizationDocument } from "./Organization";

describe("Entidade Organization (tabela organizations)", () => {
  const sampleDoc: OrganizationDocument = {
    nome: "ONG Amigos dos Bichos",
    slug: "amigos-dos-bichos",
    cidade: "Alegrete",
    situacao: "ativa",
    cnpj: "11222333000181",
    telefone: "5133334444",
    email: "contato@amigos.org",
  };

  it("cria organização válida via create()", () => {
    const org = Organization.create({
      nome: "  ONG Amigos dos Bichos  ",
      slug: "Amigos-Dos-Bichos",
      cidade: " Alegrete ",
      cnpj: "11.222.333/0001-81",
      email: "contato@amigos.org",
      telefone: " (51) 3333-4444 ",
    });

    expect(org.nome).toBe("ONG Amigos dos Bichos");
    expect(org.slug).toBe("amigos-dos-bichos");
    expect(org.cidade).toBe("Alegrete");
    expect(org.cnpj).toBe("11222333000181");
    expect(org.situacao).toBe("ativa");
    expect(org.isOperational()).toBe(true);
  });

  it("recusa nome menor que 2 caracteres no create()", () => {
    expect(() =>
      Organization.create({
        nome: "A",
        slug: "ong-valida",
        cidade: "Alegrete",
      }),
    ).toThrow("Nome da organização deve ter no mínimo 2 caracteres.");
  });

  it("recusa cidade vazia no create()", () => {
    expect(() =>
      Organization.create({
        nome: "ONG Válida",
        slug: "ong-valida",
        cidade: "   ",
      }),
    ).toThrow("Cidade é obrigatória.");
  });

  it("recusa slug em formato inválido no create()", () => {
    expect(() =>
      Organization.create({
        nome: "ONG Válida",
        slug: "-slug-invalido-",
        cidade: "Alegrete",
      }),
    ).toThrow();
  });

  it("recusa CNPJ inválido no create()", () => {
    expect(() =>
      Organization.create({
        nome: "ONG Válida",
        slug: "ong-valida",
        cidade: "Alegrete",
        cnpj: "11111111111111",
      }),
    ).toThrow();
  });

  it("reconstitui com fromDocument() confiando no banco e converte para toDocument() sem perda", () => {
    const org = Organization.fromDocument(sampleDoc);

    expect(org.nome).toBe("ONG Amigos dos Bichos");
    expect(org.slug).toBe("amigos-dos-bichos");
    expect(org.cidade).toBe("Alegrete");
    expect(org.cnpj).toBe("11222333000181");
    expect(org.situacao).toBe("ativa");

    expect(org.toDocument()).toEqual(sampleDoc);
  });

  it("fromDocument() tolera dados legados sem travar leitura", () => {
    const legacyDoc: OrganizationDocument = {
      nome: "ONG Antiga",
      slug: "slug_com_underline_legado",
      cidade: "Alegrete",
      situacao: "ativa",
      cnpj: "00000000000000",
    };

    const org = Organization.fromDocument(legacyDoc);
    expect(org.slug).toBe("slug_com_underline_legado");
    expect(org.toDocument()).toEqual(legacyDoc);
  });

  it("gerencia suspensão e impede suspender ONG já suspensa (Regra 7)", () => {
    const org = Organization.fromDocument(sampleDoc);
    expect(org.isOperational()).toBe(true);

    org.suspend();
    expect(org.isOperational()).toBe(false);
    expect(org.situacao).toBe("suspensa");

    expect(() => org.suspend()).toThrow("A organização já está suspensa.");
  });

  it("gerencia reativação e impede reativar ONG já ativa (Regra 7)", () => {
    const org = Organization.fromDocument({
      ...sampleDoc,
      situacao: "suspensa",
    });
    expect(org.isOperational()).toBe(false);

    org.reactivate();
    expect(org.isOperational()).toBe(true);
    expect(org.situacao).toBe("ativa");

    expect(() => org.reactivate()).toThrow("A organização já está ativa.");
  });
});
