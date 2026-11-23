import { describe, expect, it } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { PersonDogLink } from "./PersonDogLink";

describe("PersonDogLink", () => {
  const dogId = "dog_123" as Id<"dogs">;
  const pessoaId = "person_456" as Id<"people">;
  const occurrenceId = "occ_789" as Id<"occurrences">;

  it("cria um novo vínculo vigente", () => {
    const link = PersonDogLink.create({
      dog_id: dogId,
      pessoa_id: pessoaId,
      inicio: 1000,
      tipo_inicio: "Adoção",
      occurrence_id_inicio: occurrenceId,
    });

    expect(link.isVigente).toBe(true);
    expect(link.dogId).toBe(dogId);
    expect(link.pessoaId).toBe(pessoaId);
    expect(link.inicio).toBe(1000);
    expect(link.fim).toBeUndefined();
    expect(link.tipoInicio).toBe("Adoção");
    expect(link.tipoFim).toBeUndefined();
    expect(link.occurrenceIdInicio).toBe(occurrenceId);
  });

  it("reidrata a partir do documento sem perdas", () => {
    const doc = {
      dog_id: dogId,
      pessoa_id: pessoaId,
      inicio: 1000,
      fim: 2000,
      tipo_inicio: "Adoção",
      tipo_fim: "Devolução a ONG",
      occurrence_id_inicio: occurrenceId,
      occurrence_id_fim: "occ_999" as Id<"occurrences">,
    };

    const link = PersonDogLink.fromDocument(doc);
    expect(link.toDocument()).toEqual(doc);
    expect(link.isVigente).toBe(false);
  });

  it("encerra o vínculo com sucesso", () => {
    const link = PersonDogLink.create({
      dog_id: dogId,
      pessoa_id: pessoaId,
      inicio: 1000,
      tipo_inicio: "Adoção",
    });

    link.close({
      fim: 1500,
      tipo_fim: "Devolução a ONG",
      occurrence_id_fim: occurrenceId,
    });

    expect(link.isVigente).toBe(false);
    expect(link.fim).toBe(1500);
    expect(link.tipoFim).toBe("Devolução a ONG");
    expect(link.occurrenceIdFim).toBe(occurrenceId);
  });

  it("recusa encerrar vínculo que já foi encerrado", () => {
    const link = PersonDogLink.create({
      dog_id: dogId,
      pessoa_id: pessoaId,
      inicio: 1000,
      tipo_inicio: "Adoção",
    });

    link.close({ fim: 1500, tipo_fim: "Devolução a ONG" });

    expect(() =>
      link.close({ fim: 1600, tipo_fim: "Transferência de Tutor" }),
    ).toThrow(/já se encontra encerrado/i);
  });

  it("recusa data de encerramento anterior ao início", () => {
    const link = PersonDogLink.create({
      dog_id: dogId,
      pessoa_id: pessoaId,
      inicio: 1000,
      tipo_inicio: "Adoção",
    });

    expect(() =>
      link.close({ fim: 999, tipo_fim: "Devolução a ONG" }),
    ).toThrow(/anterior ao início/i);
  });

  it("recusa tipo de encerramento em branco", () => {
    const link = PersonDogLink.create({
      dog_id: dogId,
      pessoa_id: pessoaId,
      inicio: 1000,
      tipo_inicio: "Adoção",
    });

    expect(() =>
      link.close({ fim: 1200, tipo_fim: "   " }),
    ).toThrow(/obrigatório/i);
  });
});
