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
  });
});
