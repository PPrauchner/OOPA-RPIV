import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc, Id } from "../../_generated/dataModel";
import { Microchip } from "../valueObjects/Microchip";
import { Dog, type DogDocument, type DogInput } from "./Dog";

const STORAGE_ID = "storage_1" as Id<"_storage">;
const PEOPLE_ID = "people_1" as Id<"people">;

const input: DogInput = {
  nome: "  Pipoca  ",
  especie: "cao",
  sexo: "femea",
  porte: "medio",
  microchip: "123 456 789 012 345",
  castrado: false,
  vacinas_em_dia: true,
  foto_perfil_storage_id: STORAGE_ID,
  raca_aparente: "  SRD ",
};

describe("Dog.create", () => {
  it("normaliza nome e microchip e começa na ONG", () => {
    const dog = Dog.create(input, { requireProfilePhoto: true });

    expect(dog.nome).toBe("Pipoca");
    expect(dog.racaAparente).toBe("SRD");
    expect(dog.microchip?.value).toBe("123456789012345");
    expect(dog.statusAtual).toBe("na_ong");
  });

  it("recusa nome em branco", () => {
    expect(() => Dog.create({ ...input, nome: "   " })).toThrow("Nome obrigatório.");
  });

  it("exige foto de perfil só quando o cadastro pede", () => {
    const semFoto = { ...input, foto_perfil_storage_id: undefined };

    expect(() => Dog.create(semFoto, { requireProfilePhoto: true })).toThrow(
      "Foto de perfil obrigatória.",
    );
    expect(Dog.create(semFoto).fotoPerfilStorageId).toBeUndefined();
  });

  it("recusa microchip com formato inválido", () => {
    expect(() => Dog.create({ ...input, microchip: "12345" })).toThrow(Microchip.MESSAGE);
  });

  it("confere nome, depois foto, depois microchip: o primeiro erro não muda", () => {
    const tudoErrado = {
      ...input,
      nome: "",
      microchip: "12345",
      foto_perfil_storage_id: undefined,
    };

    expect(() => Dog.create(tudoErrado, { requireProfilePhoto: true })).toThrow(
      "Nome obrigatório.",
    );
    expect(() =>
      Dog.create({ ...tudoErrado, nome: "Pipoca" }, { requireProfilePhoto: true }),
    ).toThrow("Foto de perfil obrigatória.");
    expect(() =>
      Dog.create({ ...tudoErrado, nome: "Pipoca" }, { requireProfilePhoto: false }),
    ).toThrow(Microchip.MESSAGE);
  });
});

describe("Dog.fromDocument", () => {
  it("confia no banco: microchip antigo fora do formato não trava a leitura", () => {
    const dog = Dog.fromDocument({
      nome: "Antigo",
      sexo: "macho",
      porte: "pequeno",
      status_atual: "na_ong",
      microchip: "12345",
      castrado: false,
      vacinas_em_dia: false,
    });

    expect(dog.microchip?.value).toBe("12345");
  });

  it("devolve ao banco o que leu, sem perda", () => {
    const document: DogDocument = {
      nome: "Pipoca",
      especie: "gato",
      sexo: "femea",
      porte: "pequeno",
      status_atual: "adotado",
      microchip: "123456789012345",
      data_nascimento_aproximada: 1609459200000,
      raca_aparente: "SRD",
      cor_pelagem: "Preta",
      caracteristicas_visuais: "Mancha branca",
      caracteristicas_comportamentais: "Calma",
      condicoes_saude: "Saudável",
      castrado: true,
      vacinas_em_dia: true,
      foto_perfil_storage_id: STORAGE_ID,
      pessoa_atual_id: PEOPLE_ID,
      observacoes: "Dócil",
    };

    expect(Dog.fromDocument(document).toDocument()).toEqual(document);
  });
});

describe("identidade do animal", () => {
  it("o animal novo ainda não tem id, e o que vem do banco carrega o dele", () => {
    const dogId = "dogs_1" as Id<"dogs">;

    expect(Dog.create(input).id).toBeUndefined();
    expect(
      Dog.fromDocument({
        _id: dogId,
        nome: "Pipoca",
        sexo: "femea",
        porte: "medio",
        status_atual: "na_ong",
        castrado: false,
        vacinas_em_dia: false,
      }).id,
    ).toBe(dogId);
  });
});

describe("Dog.updateProfile", () => {
  const base = (): Dog => Dog.create(input, { requireProfilePhoto: true });
  const changes = {
    nome: "Pipoca Nova",
    especie: "cao",
    sexo: "femea",
    porte: "grande",
    castrado: true,
    vacinas_em_dia: false,
  } as const;

  it("recusa nome em branco", () => {
    expect(() => base().updateProfile({ ...changes, nome: " " })).toThrow("Nome obrigatório.");
  });

  it("campo opcional que não vem mantém o valor atual", () => {
    const dog = base();

    dog.updateProfile(changes);

    expect(dog.nome).toBe("Pipoca Nova");
    expect(dog.porte).toBe("grande");
    expect(dog.racaAparente).toBe("SRD");
    expect(dog.fotoPerfilStorageId).toBe(STORAGE_ID);
    expect(dog.microchip?.value).toBe("123456789012345");
    expect(dog.statusAtual).toBe("na_ong");
  });

  it("campo opcional que vem substitui o valor atual", () => {
    const dog = base();

    dog.updateProfile({ ...changes, raca_aparente: " Vira-lata " });

    expect(dog.racaAparente).toBe("Vira-lata");
  });
});

describe("documento do animal", () => {
  it("cobre todos os campos da tabela dogs", () => {
    type Sistema = "_id" | "_creationTime";
    type Controle =
      | "organization_id"
      | "criado_em"
      | "criado_por"
      | "atualizado_em"
      | "atualizado_por";

    expectTypeOf<keyof Doc<"dogs">>().toEqualTypeOf<keyof DogDocument | Sistema | Controle>();
  });
});
