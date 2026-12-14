import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc } from "../../../_generated/dataModel";
import {
  OccurrenceType,
  type OccurrenceTypeDocument,
} from "../../../domain/entities/OccurrenceType";

const input = {
  nome: "  Passeio   longo ",
  categoria: "rotina" as const,
  requer_foto: false,
  gravidade_padrao: "info" as const,
};

describe("OccurrenceType", () => {
  it("nasce ativo, com o nome sem espaços sobrando", () => {
    const type = OccurrenceType.create(input);

    expect(type.nome).toBe("Passeio longo");
    expect(type.ativo).toBe(true);
  });

  it("recusa nome em branco, ao criar e ao renomear", () => {
    expect(() => OccurrenceType.create({ ...input, nome: "  " })).toThrow(
      "Nome do tipo obrigatório.",
    );
    expect(() => OccurrenceType.create(input).rename(" ")).toThrow("Nome do tipo obrigatório.");
  });

  it("não deixa renomear nem trocar a categoria de tipos reservados", () => {
    const type = OccurrenceType.fromDocument({
      ...input,
      categoria: "outro",
      nome: OccurrenceType.RECTIFICATION_NAME,
      ativo: true,
    });

    expect(() => type.rename("Outro nome")).toThrow(
      /Correção\/Retificação.{0,4} é usado pelo sistema e não pode ser renomeado/,
    );
    expect(() =>
      type.configure({
        categoria: "rotina",
        requer_foto: false,
        gravidade_padrao: "info",
      }),
    ).toThrow(/categoria do tipo .{0,4}Correção\/Retificação.{0,4} é usada pelo sistema/);
    expect(type.nome).toBe(OccurrenceType.RECTIFICATION_NAME);
    expect(() => type.rename(OccurrenceType.RECTIFICATION_NAME)).not.toThrow();
    expect(() =>
      OccurrenceType.create({ ...input, nome: "Adoção" }),
    ).toThrow(/Adoção.{0,4} é reservado pelo sistema/);
  });

  it("setActive diz se houve mudança", () => {
    const type = OccurrenceType.create(input);

    expect(type.setActive(true)).toBe(false);
    expect(type.setActive(false)).toBe(true);
    expect(type.ativo).toBe(false);
  });

  it("documento cobre a tabela occurrence_types e volta sem perda", () => {
    const document: OccurrenceTypeDocument = OccurrenceType.create(input).toDocument();

    expect(OccurrenceType.fromDocument(document).toDocument()).toEqual(document);
    expectTypeOf<keyof Doc<"occurrence_types">>().toEqualTypeOf<
      | keyof OccurrenceTypeDocument
      | "_id"
      | "_creationTime"
      | "organization_id"
      | "criado_em"
      | "criado_por"
      | "atualizado_em"
      | "atualizado_por"
    >();
  });
});
