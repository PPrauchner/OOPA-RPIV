import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc, Id } from "../../../_generated/dataModel";
import {
  PublicReport,
  type PublicReportDocument,
} from "../../../domain/entities/PublicReport";

const OCCURRENCE_ID = "occurrences_1" as Id<"occurrences">;

const document: PublicReportDocument = {
  tipo_denuncia: "maus_tratos",
  descricao: "Relato",
  fotos: [],
  status: "novo",
};

describe("PublicReport", () => {
  it("marcar como convertida liga a denúncia à ocorrência", () => {
    const report = PublicReport.fromDocument(document);

    report.markConverted(OCCURRENCE_ID);

    expect(report.status).toBe("convertido");
    expect(report.occurrenceIdGerada).toBe(OCCURRENCE_ID);
  });

  it("recusa converter o que já foi convertido ou arquivado", () => {
    expect(() =>
      PublicReport.fromDocument({ ...document, status: "convertido" }).assertCanConvert(),
    ).toThrow("Denúncia já convertida em ocorrência.");
    expect(() =>
      PublicReport.fromDocument({ ...document, status: "arquivado" }).markConverted(OCCURRENCE_ID),
    ).toThrow("Denúncia arquivada não pode ser convertida.");
  });

  it("o texto da ocorrência junta o relato e quem denunciou", () => {
    expect(PublicReport.fromDocument(document).occurrenceDescription()).toBe("Relato");
    expect(
      PublicReport.fromDocument({
        ...document,
        nome_denunciante: "Ana",
        contato: "5599",
      }).occurrenceDescription(),
    ).toBe("Relato\n\nDenunciante: Ana · 5599");
  });

  it("documento cobre a tabela public_reports e volta sem perda", () => {
    expect(PublicReport.fromDocument(document).toDocument()).toEqual(document);
    expectTypeOf<keyof Doc<"public_reports">>().toEqualTypeOf<
      keyof PublicReportDocument | "_id" | "_creationTime" | "organization_id" | "criado_em"
    >();
  });
});
