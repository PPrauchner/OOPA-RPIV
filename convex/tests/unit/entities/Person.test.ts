import { describe, expect, it } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import { Address, Cpf, Email, Phone, Rg } from "../../../domain/valueObjects";
import { Person, type PersonDocument } from "../../../domain/entities/Person";

describe("Entidade Person", () => {
  const sampleDoc: PersonDocument = {
    nome_completo: "Maria da Silva",
    cpf: "52998224725",
    rg: "123456789",
    telefone: "51988887777",
    email: "maria@exemplo.com",
    endereco_logradouro: "Rua das Flores",
    endereco_numero: "123",
    endereco_complemento: "Apto 4",
    endereco_cep: "90000000",
    bairro_id: "bairro_123" as Id<"bairros">,
    data_nascimento: 631152000000,
    data_cadastro_cadunico: 1609459200000,
    papeis: ["tutor"],
    observacoes: "Adotante responsável",
  };

  it("converte documento plano para entidade e de volta para documento sem perda", () => {
    const person = Person.fromDocument(sampleDoc);

    expect(person.nomeCompleto).toBe("Maria da Silva");
    expect(person.cpf).toBeInstanceOf(Cpf);
    expect(person.cpf?.value).toBe("52998224725");
    expect(person.rg).toBeInstanceOf(Rg);
    expect(person.phone).toBeInstanceOf(Phone);
    expect(person.email).toBeInstanceOf(Email);
    expect(person.address).toBeInstanceOf(Address);
    expect(person.address.cep?.formatted()).toBe("90000-000");

    const exported = person.toDocument();
    expect(exported).toEqual(sampleDoc);
  });

  it("lê CPF persistido antigo sem aplicar a validação atual", () => {
    expect(() =>
      Person.fromDocument({
        ...sampleDoc,
        cpf: "12345678901",
      }),
    ).not.toThrow();
  });

  it("gera snapshot congelado para ocorrências", () => {
    const person = Person.fromDocument(sampleDoc);
    const snap = person.snapshot("Centro");

    expect(snap).toEqual({
      nome_completo: "Maria da Silva",
      cpf: "52998224725",
      rg: "123456789",
      telefone: "51988887777",
      email: "maria@exemplo.com",
      endereco_logradouro: "Rua das Flores",
      endereco_numero: "123",
      endereco_complemento: "Apto 4",
      endereco_cep: "90000000",
      bairro_id: "bairro_123" as Id<"bairros">,
      bairro_nome: "Centro",
      data_nascimento: 631152000000,
      observacoes: "Adotante responsável",
    });
  });

  describe("alertLevel", () => {
    const person = Person.fromDocument(sampleDoc);

    it("retorna 'none' quando não há ocorrências", () => {
      const alert = person.alertLevel([]);
      expect(alert).toEqual({ level: "none", altaCount: 0, mediaCount: 0 });
    });

    it("retorna 'none' quando só há ocorrências baixas ou informativas", () => {
      const alert = person.alertLevel([{ gravidade: "baixa" }, { gravidade: "info" }]);
      expect(alert.level).toBe("none");
    });

    it("retorna 'yellow' quando há ocorrência média e nenhuma alta", () => {
      const alert = person.alertLevel([
        { gravidade: "baixa" },
        { gravidade: "media" },
        { gravidade: "media" },
      ]);
      expect(alert.level).toBe("yellow");
      expect(alert.mediaCount).toBe(2);
      expect(alert.altaCount).toBe(0);
    });

    it("retorna 'red' quando há pelo menos uma ocorrência alta", () => {
      const alert = person.alertLevel([{ gravidade: "media" }, { gravidade: "alta" }]);
      expect(alert.level).toBe("red");
      expect(alert.altaCount).toBe(1);
      expect(alert.mediaCount).toBe(1);
    });

    it("ignora ocorrências não atribuíveis à pessoa", () => {
      const alert = person.alertLevel([
        { gravidade: "alta", atribuivel_a_pessoa: false },
        { gravidade: "media" },
      ]);
      expect(alert.level).toBe("yellow");
      expect(alert.altaCount).toBe(0);
      expect(alert.mediaCount).toBe(1);
    });
  });
});
