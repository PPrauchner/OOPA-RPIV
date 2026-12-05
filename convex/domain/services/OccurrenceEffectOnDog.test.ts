import { describe, expect, it } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { Dog, type DogDocument } from "../entities/Dog";
import { OccurrenceEffectOnDog } from "./OccurrenceEffectOnDog";

const DOG_ID = "dogs_1" as Id<"dogs">;
const PESSOA_1 = "people_1" as Id<"people">;
const PESSOA_2 = "people_2" as Id<"people">;
const OCCURRENCE_ID = "occurrences_1" as Id<"occurrences">;

function createTestDog(initialStatus: DogDocument["status_atual"] = "na_ong", pessoaId?: Id<"people">): Dog {
  const dog = Dog.fromDocument({
    _id: DOG_ID,
    nome: "Pipoca",
    especie: "cao",
    sexo: "femea",
    porte: "medio",
    status_atual: initialStatus,
    castrado: true,
    vacinas_em_dia: true,
  });

  if (pessoaId) {
    dog.transferCustody(pessoaId, {
      em: 1000,
      tipo: "Entrada",
    });
  }

  return dog;
}

describe("OccurrenceEffectOnDog (Domain Service)", () => {
  const service = new OccurrenceEffectOnDog();

  it("hasEffect identifica tipos que produzem efeito sobre o animal", () => {
    expect(OccurrenceEffectOnDog.hasEffect("Adoção")).toBe(true);
    expect(OccurrenceEffectOnDog.hasEffect("Transferência de Tutor")).toBe(true);
    expect(OccurrenceEffectOnDog.hasEffect("Devolução a ONG")).toBe(true);
    expect(OccurrenceEffectOnDog.hasEffect("Abandono Suspeito")).toBe(true);
    expect(OccurrenceEffectOnDog.hasEffect("Óbito")).toBe(true);
    expect(OccurrenceEffectOnDog.hasEffect("Obito")).toBe(true);
    expect(OccurrenceEffectOnDog.hasEffect("Fuga Confirmada")).toBe(true);

    expect(OccurrenceEffectOnDog.hasEffect("Consulta/Visualizacao")).toBe(false);
    expect(OccurrenceEffectOnDog.hasEffect("Vacinação")).toBe(false);
    expect(OccurrenceEffectOnDog.hasEffect("Castracao")).toBe(false);
    expect(OccurrenceEffectOnDog.hasEffect("Outro")).toBe(false);
  });

  it("linha Adoção: transfere a guarda para a pessoa e altera status para 'adotado'", () => {
    const dog = createTestDog("na_ong");

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
        pessoa_id: PESSOA_1,
      },
      "Adoção",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("adotado");
    expect(dog.pessoaAtualId).toBe(PESSOA_1);
    expect(dog.vigenteCustody?.pessoaId).toBe(PESSOA_1);
    expect(dog.vigenteCustody?.inicio).toBe(2000);
    expect(dog.vigenteCustody?.tipoInicio).toBe("Adoção");
  });

  it("linha Adoção: lança erro se não houver pessoa de destino", () => {
    const dog = createTestDog("na_ong");

    expect(() =>
      service.apply(
        dog,
        {
          _id: OCCURRENCE_ID,
          data_ocorrencia: 2000,
        },
        "Adoção",
      ),
    ).toThrow("Adoção exige pessoa de destino.");
  });

  it("linha Transferência de Tutor: transfere a guarda e preserva a situação atual", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
        pessoa_id: PESSOA_2,
      },
      "Transferência de Tutor",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("adotado");
    expect(dog.pessoaAtualId).toBe(PESSOA_2);
    expect(dog.vigenteCustody?.pessoaId).toBe(PESSOA_2);
    expect(dog.closedCustody?.pessoaId).toBe(PESSOA_1);
    expect(dog.closedCustody?.fim).toBe(2000);
    expect(dog.closedCustody?.tipoFim).toBe("Transferência de Tutor");
  });

  it("linha Transferência de Tutor: lança erro se não houver pessoa de destino", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    expect(() =>
      service.apply(
        dog,
        {
          _id: OCCURRENCE_ID,
          data_ocorrencia: 2000,
        },
        "Transferência de Tutor",
      ),
    ).toThrow("Transferência exige pessoa de destino.");
  });

  it("linha Devolução a ONG: encerra a guarda e altera status para 'na_ong'", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
      },
      "Devolução a ONG",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("na_ong");
    expect(dog.pessoaAtualId).toBeUndefined();
    expect(dog.vigenteCustody).toBeUndefined();
    expect(dog.closedCustody?.fim).toBe(2000);
    expect(dog.closedCustody?.tipoFim).toBe("Devolução a ONG");
  });

  it("linha Abandono Suspeito: encerra a guarda e preserva a situação atual", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
      },
      "Abandono Suspeito",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("adotado");
    expect(dog.pessoaAtualId).toBeUndefined();
    expect(dog.vigenteCustody).toBeUndefined();
    expect(dog.closedCustody?.tipoFim).toBe("Abandono Suspeito");
  });

  it("linha Óbito (com acento): encerra a guarda e altera status para 'falecido'", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
      },
      "Óbito",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("falecido");
    expect(dog.pessoaAtualId).toBeUndefined();
    expect(dog.vigenteCustody).toBeUndefined();
    expect(dog.closedCustody?.tipoFim).toBe("Óbito");
  });

  it("linha Obito (sem acento, R1): encerra a guarda e altera status para 'falecido'", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
      },
      "Obito",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("falecido");
    expect(dog.pessoaAtualId).toBeUndefined();
  });

  it("linha Fuga Confirmada: preserva a guarda e altera status para 'desaparecido'", () => {
    const dog = createTestDog("adotado", PESSOA_1);

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
      },
      "Fuga Confirmada",
    );

    expect(hadEffect).toBe(true);
    expect(dog.statusAtual).toBe("desaparecido");
    expect(dog.pessoaAtualId).toBe(PESSOA_1);
    expect(dog.vigenteCustody?.pessoaId).toBe(PESSOA_1);
    expect(dog.closedCustody).toBeUndefined();
  });

  it("tipo sem efeito: não altera guarda nem situação do animal e devolve false", () => {
    const dog = createTestDog("na_ong");

    const hadEffect = service.apply(
      dog,
      {
        _id: OCCURRENCE_ID,
        data_ocorrencia: 2000,
      },
      "Consulta/Visualizacao",
    );

    expect(hadEffect).toBe(false);
    expect(dog.statusAtual).toBe("na_ong");
    expect(dog.pessoaAtualId).toBeUndefined();
    expect(dog.vigenteCustody).toBeUndefined();
  });
});
