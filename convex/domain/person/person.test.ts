import { expect, test } from "vitest";

import { Person, type PersonDocument } from "./person";

const DOCUMENT: PersonDocument = {
  nome_completo: " Maria Silva ",
  cpf: "529.982.247-25",
  rg: "12.345.678-x",
  telefone: "(11) 98888-0001",
  email: " maria@example.com ",
  endereco_logradouro: " Rua das Flores ",
  endereco_numero: " 10 ",
  endereco_complemento: " Apto 2 ",
  endereco_cep: "01001-000",
  bairro_id: "bairro-1",
  data_nascimento: 1_000,
  data_cadastro_cadunico: 2_000,
  papeis: ["tutor", "denunciante"],
  observacoes: " Observação ",
};

test("Person round-trips through fromDocument/toDocument with a flat address", () => {
  const person = Person.fromDocument(DOCUMENT);

  expect(person.toDocument()).toEqual({
    nome_completo: "Maria Silva",
    cpf: "52998224725",
    rg: "12345678X",
    telefone: "11988880001",
    email: "maria@example.com",
    endereco_logradouro: "Rua das Flores",
    endereco_numero: "10",
    endereco_complemento: "Apto 2",
    endereco_cep: "01001000",
    bairro_id: "bairro-1",
    data_nascimento: 1_000,
    data_cadastro_cadunico: 2_000,
    papeis: ["tutor", "denunciante"],
    observacoes: "Observação",
  });
  expect(Object.isFrozen(person)).toBe(true);
});

test("Person snapshot preserves the occurrence fields and optional bairro name", () => {
  const person = Person.create(DOCUMENT);

  expect(person.snapshot("Centro")).toEqual({
    nome_completo: "Maria Silva",
    cpf: "52998224725",
    rg: "12345678X",
    telefone: "11988880001",
    email: "maria@example.com",
    endereco_logradouro: "Rua das Flores",
    endereco_numero: "10",
    endereco_complemento: "Apto 2",
    endereco_cep: "01001000",
    bairro_id: "bairro-1",
    bairro_nome: "Centro",
    data_nascimento: 1_000,
    observacoes: "Observação",
  });
});

test.each([
  {
    occurrences: [{ gravidade: "alta" }, { gravidade: "media" }],
    expected: { level: "red", altaCount: 1, mediaCount: 1 },
  },
  {
    occurrences: [{ gravidade: "media" }, { gravidade: "baixa" }],
    expected: { level: "yellow", altaCount: 0, mediaCount: 1 },
  },
  {
    occurrences: [{ gravidade: "baixa" }, { gravidade: "info" }],
    expected: { level: "none", altaCount: 0, mediaCount: 0 },
  },
])("Person.alertLevel calculates level and counts", ({ occurrences, expected }) => {
  expect(Person.alertLevel(occurrences)).toEqual(expected);
});
