import { describe, expect, it } from "vitest";

import { Organization, type OrganizationDocument } from "./Organization";
import { OrganizationProfile } from "./OrganizationProfile";

const DOC: OrganizationDocument = {
  nome: "ONG Esperança",
  cidade: "Alegrete",
  slug: "ong-esperanca",
  cnpj: "11444777000161",
  email: "contato@ong.local",
  telefone: "5534210000",
  situacao: "ativa",
};

describe("Organization", () => {
  it("nasce ativa, com slug e CNPJ normalizados", () => {
    const org = Organization.create({
      nome: " ONG Esperança ",
      cidade: "Alegrete",
      slug: " ONG-Esperanca ",
      cnpj: "11.444.777/0001-61",
    });
    expect(org.toDocument()).toMatchObject({
      nome: "ONG Esperança",
      slug: "ong-esperanca",
      cnpj: "11444777000161",
      situacao: "ativa",
    });
    expect(org.isOperational()).toBe(true);
  });

  it("ida e volta fromDocument → toDocument sem perda", () => {
    expect(Organization.fromDocument(DOC).toDocument()).toEqual(DOC);
  });

  it("suspende e reativa, recusando repetir a situação atual", () => {
    const suspensa = Organization.fromDocument(DOC).suspend();
    expect(suspensa.situacao).toBe("suspensa");
    expect(suspensa.isOperational()).toBe(false);
    expect(() => suspensa.suspend()).toThrow("A organização já está suspensa.");

    const reativada = suspensa.reactivate();
    expect(reativada.isOperational()).toBe(true);
    expect(() => reativada.reactivate()).toThrow("A organização já está ativa.");
  });

  it("não existe com slug ou CNPJ inválido", () => {
    expect(() => Organization.create({ ...DOC, slug: "x" })).toThrow(/Slug inválido/);
    expect(() => Organization.create({ ...DOC, cnpj: "11111111111111" })).toThrow("CNPJ inválido.");
  });
});

describe("OrganizationProfile", () => {
  it("normaliza CNPJ e cores, e cor vazia fica de fora", () => {
    const profile = OrganizationProfile.create({
      razao_social: " Associação Esperança ",
      cnpj: "11.444.777/0001-61",
      cor_marca: "#A8651F",
      cor_superficie: "  ",
      nome_fantasia: "",
    });
    expect(profile.toDocument()).toMatchObject({
      razao_social: "Associação Esperança",
      cnpj: "11444777000161",
      cor_marca: "#a8651f",
      cor_superficie: undefined,
      nome_fantasia: undefined,
    });
    expect(profile.displayName()).toBe("Associação Esperança");
  });

  it("ida e volta fromDocument → toDocument sem perda, com endereço plano e marca", () => {
    const doc = {
      razao_social: "Associação Esperança",
      nome_fantasia: "Esperança",
      cnpj: "11444777000161",
      inscricao_estadual: "123",
      endereco_logradouro: "Rua A",
      endereco_numero: "10",
      endereco_complemento: "Sala 2",
      endereco_cep: "97540000",
      telefone: "5534210000",
      email: "contato@ong.local",
      cor_marca: "#a8651f",
      cor_superficie: "#1f5ca8",
    };
    expect(OrganizationProfile.fromDocument(doc).toDocument()).toEqual(doc);
  });
});
