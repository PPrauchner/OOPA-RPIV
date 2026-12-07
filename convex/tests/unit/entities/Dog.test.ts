import { describe, expect, it } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import { Microchip } from "../../../domain/valueObjects/Microchip";
import { Dog, type DogDocument } from "../../../domain/entities/Dog";

describe("Entidade Dog e Value Object Microchip", () => {
  describe("Microchip", () => {
    it("valida e normaliza microchip com exatamente 15 dígitos", () => {
      const chip = Microchip.create("123 456 789 012 345");
      expect(chip.value).toBe("123456789012345");
      expect(chip.formatted()).toBe("123 456 789 012 345");
    });

    it("recusa microchip com tamanho diferente de 15 dígitos", () => {
      expect(Microchip.validate("12345678901234")).toBe(Microchip.MESSAGE);
      expect(Microchip.validate("1234567890123456")).toBe(Microchip.MESSAGE);
      expect(() => Microchip.create("12345")).toThrow(Microchip.MESSAGE);
    });

    it("compara igualdade estrutural", () => {
      const a = Microchip.create("123456789012345");
      const b = Microchip.create("123 456 789 012 345");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Dog", () => {
    const sampleDogDoc: DogDocument = {
      nome: "Pipoca",
      especie: "cao",
      sexo: "femea",
      porte: "medio",
      status_atual: "na_ong",
      microchip: "123456789012345",
      data_nascimento_aproximada: 1609459200000,
      raca_aparente: "SRD",
      cor_pelagem: "Caramelo",
      castrado: true,
      vacinas_em_dia: true,
      foto_perfil_storage_id: "storage_123" as Id<"_storage">,
      observacoes: "Dócil",
    };

    it("converte documento plano para entidade e preserva todos os dados na volta", () => {
      const dog = Dog.fromDocument(sampleDogDoc);

      expect(dog.nome).toBe("Pipoca");
      expect(dog.microchip).toBeInstanceOf(Microchip);
      expect(dog.microchip?.value).toBe("123456789012345");
      expect(dog.statusAtual).toBe("na_ong");

      const exported = dog.toDocument();
      expect(exported).toEqual(sampleDogDoc);
    });

    it("changeStatus detecta mudança quando a nova situação é diferente", () => {
      const dog = Dog.fromDocument(sampleDogDoc);

      const result = dog.changeStatus("adotado");
      expect(result.changed).toBe(true);
      expect(result.previousStatus).toBe("na_ong");
      expect(result.currentStatus).toBe("adotado");
      expect(dog.statusAtual).toBe("adotado");
    });

    it("changeStatus retorna changed: false quando a situação é a mesma", () => {
      const dog = Dog.fromDocument(sampleDogDoc);

      const result = dog.changeStatus("na_ong");
      expect(result.changed).toBe(false);
      expect(result.previousStatus).toBe("na_ong");
      expect(result.currentStatus).toBe("na_ong");
      expect(dog.statusAtual).toBe("na_ong");
    });

    describe("Guarda e Agregado (Fatia B)", () => {
      const pessoa1 = "people_1" as Id<"people">;
      const pessoa2 = "people_2" as Id<"people">;
      const occurrence1 = "occurrences_1" as Id<"occurrences">;
      const occurrence2 = "occurrences_2" as Id<"occurrences">;

      it("transferCustody abre guarda e espelha o guardião no cão", () => {
        const dog = Dog.fromDocument(sampleDogDoc);
        expect(dog.pessoaAtualId).toBeUndefined();
        expect(dog.vigenteCustody).toBeUndefined();

        dog.transferCustody(pessoa1, {
          em: 1000,
          tipo: "Adoção",
          ocorrencia: occurrence1,
        });

        expect(dog.pessoaAtualId).toBe(pessoa1);
        expect(dog.vigenteCustody).toBeDefined();
        expect(dog.vigenteCustody?.pessoaId).toBe(pessoa1);
        expect(dog.vigenteCustody?.inicio).toBe(1000);
        expect(dog.vigenteCustody?.tipoInicio).toBe("Adoção");
        expect(dog.vigenteCustody?.fim).toBeUndefined();
        expect(dog.vigenteCustody?.isVigente()).toBe(true);
      });

      it("transferCustody subsequente fecha a anterior e nunca deixa duas vigentes", () => {
        const dog = Dog.fromDocument(sampleDogDoc);

        dog.transferCustody(pessoa1, {
          em: 1000,
          tipo: "Adoção",
          ocorrencia: occurrence1,
        });

        const primeiraGuarda = dog.vigenteCustody;

        dog.transferCustody(pessoa2, {
          em: 2000,
          tipo: "Transferência de Tutor",
          ocorrencia: occurrence2,
        });

        expect(primeiraGuarda?.fim).toBe(2000);
        expect(primeiraGuarda?.tipoFim).toBe("Transferência de Tutor");
        expect(primeiraGuarda?.isVigente()).toBe(false);

        expect(dog.pessoaAtualId).toBe(pessoa2);
        expect(dog.vigenteCustody).toBeDefined();
        expect(dog.vigenteCustody?.pessoaId).toBe(pessoa2);
        expect(dog.vigenteCustody?.inicio).toBe(2000);
        expect(dog.vigenteCustody?.isVigente()).toBe(true);
        expect(dog.closedCustody).toBe(primeiraGuarda);
      });

      it("endCustody encerra a guarda vigente sem abrir outra e remove o guardião", () => {
        const dog = Dog.fromDocument(sampleDogDoc);

        dog.transferCustody(pessoa1, {
          em: 1000,
          tipo: "Adoção",
          ocorrencia: occurrence1,
        });

        dog.endCustody({
          em: 1500,
          tipo: "Devolução a ONG",
          ocorrencia: occurrence2,
        });

        expect(dog.pessoaAtualId).toBeUndefined();
        expect(dog.vigenteCustody).toBeUndefined();
        expect(dog.closedCustody?.fim).toBe(1500);
        expect(dog.closedCustody?.tipoFim).toBe("Devolução a ONG");
      });

      it("carregamento tolera guardião sem guarda vigente como estado legado (R2)", () => {
        const legadoDoc: DogDocument = {
          ...sampleDogDoc,
          pessoa_atual_id: pessoa1,
        };

        const dog = Dog.fromDocument(legadoDoc);
        expect(dog.pessoaAtualId).toBe(pessoa1);
        expect(dog.vigenteCustody).toBeUndefined();
      });
    });
  });
});
