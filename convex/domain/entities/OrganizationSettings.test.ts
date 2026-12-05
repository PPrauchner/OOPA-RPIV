import { describe, expect, it } from "vitest";

import type { Id } from "../../_generated/dataModel";
import {
  OrganizationSettings,
  type OrganizationSettingsDocument,
} from "./OrganizationSettings";

describe("Entidade OrganizationSettings (tabela organization_settings)", () => {
  const dummyOrgId = "k1700000000000000000000001" as Id<"organizations">;

  const sampleDoc: OrganizationSettingsDocument = {
    organization_id: dummyOrgId,
    razao_social: "Associação Amigos dos Bichos",
    nome_fantasia: "Amigos dos Bichos",
    cnpj: "11222333000181",
    inscricao_estadual: "ISENTO",
    endereco_logradouro: "Rua Central",
    endereco_numero: "100",
    endereco_complemento: "Sala 1",
    endereco_cep: "97500000",
    bairro_id: "k2700000000000000000000001" as Id<"bairros">,
    telefone: "5133334444",
    email: "contato@amigos.org",
    cor_marca: "#a8651f",
    cor_superficie: "#1f5ca8",
  };

  it("cria settings válidos via create()", () => {
    const settings = OrganizationSettings.create({
      organizationId: dummyOrgId,
      razaoSocial: "  Associação Amigos dos Bichos  ",
      nomeFantasia: " Amigos dos Bichos ",
      cnpj: "11.222.333/0001-81",
      enderecoCep: "97500-000",
      corMarca: "#A8651F",
      corSuperficie: "#1F5CA8",
    });

    expect(settings.razaoSocial).toBe("Associação Amigos dos Bichos");
    expect(settings.nomeFantasia).toBe("Amigos dos Bichos");
    expect(settings.cnpj).toBe("11222333000181");
    expect(settings.enderecoCep).toBe("97500000");
    expect(settings.corMarca).toBe("#a8651f");
    expect(settings.corSuperficie).toBe("#1f5ca8");
  });

  it("recusa razão social vazia no create()", () => {
    expect(() =>
      OrganizationSettings.create({
        organizationId: dummyOrgId,
        razaoSocial: "   ",
        cnpj: "11222333000181",
      }),
    ).toThrow("Razão social obrigatória.");
  });

  it("recusa CNPJ inválido no create()", () => {
    expect(() =>
      OrganizationSettings.create({
        organizationId: dummyOrgId,
        razaoSocial: "Associação",
        cnpj: "11111111111111",
      }),
    ).toThrow();
  });

  it("reconstitui com fromDocument() e converte para toDocument() sem perda", () => {
    const settings = OrganizationSettings.fromDocument(sampleDoc);

    expect(settings.razaoSocial).toBe("Associação Amigos dos Bichos");
    expect(settings.cnpj).toBe("11222333000181");
    expect(settings.corMarca).toBe("#a8651f");
    expect(settings.toDocument()).toEqual(sampleDoc);
  });
});
