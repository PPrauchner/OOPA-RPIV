import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc } from "../../../_generated/dataModel";
import {
  RescueRequest,
  type RescueRequestDocument,
} from "../../../domain/entities/RescueRequest";

const input = {
  tipo: " atropelado ",
  gravidade: "alta" as const,
  descricao_solicitante: " Na avenida ",
  local_descricao: "   ",
  fotos: [],
};

describe("RescueRequest", () => {
  it("nasce aberta, com os textos tratados", () => {
    expect(RescueRequest.create(input).toDocument()).toMatchObject({
      tipo: "atropelado",
      descricao_solicitante: "Na avenida",
      local_descricao: undefined,
      status: "aberta",
    });
  });

  it("exige tipo antes de descrição", () => {
    expect(() =>
      RescueRequest.create({ ...input, tipo: " ", descricao_solicitante: " " }),
    ).toThrow("Tipo de resgate obrigatório.");
    expect(() => RescueRequest.create({ ...input, descricao_solicitante: " " })).toThrow(
      "Descrição obrigatória.",
    );
  });

  it("changeStatus informa a situação anterior e ignora a repetida", () => {
    const rescue = RescueRequest.create(input);

    expect(rescue.changeStatus("aberta")).toEqual({ changed: false, previousStatus: "aberta" });
    expect(rescue.changeStatus("concluida")).toEqual({
      changed: true,
      previousStatus: "aberta",
    });
    expect(rescue.changeStatus("aberta").changed).toBe(true);
  });

  it("a descrição da ONG é obrigatória", () => {
    const rescue = RescueRequest.create(input);

    expect(() => rescue.describeByOng("  ")).toThrow("Descrição obrigatória.");
    rescue.describeByOng(" Equipe a caminho ");
    expect(rescue.descricaoOng).toBe("Equipe a caminho");
  });

  it("documento cobre a tabela rescue_requests e volta sem perda", () => {
    const document: RescueRequestDocument = {
      ...RescueRequest.create(input).toDocument(),
      descricao_ong: " como está ",
    };

    expect(RescueRequest.fromDocument(document).toDocument()).toEqual(document);
    expectTypeOf<keyof Doc<"rescue_requests">>().toEqualTypeOf<
      | keyof RescueRequestDocument
      | "_id"
      | "_creationTime"
      | "organization_id"
      | "criado_por"
      | "criado_em"
      | "atualizado_em"
    >();
  });
});
