import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc, Id } from "../../../_generated/dataModel";
import {
  Occurrence,
  type OccurrenceDocument,
  type RecordOccurrenceInput,
} from "../../../domain/entities/Occurrence";
import {
  OccurrencePhoto,
  type OccurrencePhotoDocument,
} from "../../../domain/entities/OccurrencePhoto";

const DOG_ID = "dogs_1" as Id<"dogs">;
const PEOPLE_ID = "people_1" as Id<"people">;
const BAIRRO_ID = "bairros_1" as Id<"bairros">;
const TYPE_ID = "occurrence_types_1" as Id<"occurrence_types">;
const RECTIFICATION_TYPE_ID = "occurrence_types_2" as Id<"occurrence_types">;
const STORAGE_ID = "storage_1" as Id<"_storage">;
const OCCURRENCE_ID = "occurrences_1" as Id<"occurrences">;

const input: RecordOccurrenceInput = {
  dogId: DOG_ID,
  type: { id: TYPE_ID, categoria: "risco", gravidadePadrao: "media" },
  descricao: "  Animal preso na corrente  ",
  dataOcorrencia: 1_700_000_000_000,
  pessoaId: PEOPLE_ID,
  pessoaSnapshot: { nome_completo: "Paula" },
  bairroId: BAIRRO_ID,
  localDescricao: " Quintal ",
  photoStorageIds: [STORAGE_ID],
};

function stored(): Occurrence {
  return Occurrence.fromDocument({
    _id: OCCURRENCE_ID,
    ...Occurrence.record(input).toDocument(),
  });
}

describe("Occurrence.record", () => {
  it("trata os textos, assume gravidade e atribuição do tipo e leva as fotos", () => {
    const occurrence = Occurrence.record(input);

    expect(occurrence.id).toBeUndefined();
    expect(occurrence.toDocument()).toMatchObject({
      descricao: "Animal preso na corrente",
      local_descricao: "Quintal",
      gravidade: "media",
      atribuivel_a_pessoa: true,
    });
    expect(occurrence.photos.map((photo) => photo.toDocument())).toEqual([
      { storage_id: STORAGE_ID, occurrence_type_id: TYPE_ID },
    ]);
  });

  it("rotina não pesa sobre a pessoa, salvo se quem registra disser", () => {
    const rotina = { ...input, type: { ...input.type, categoria: "rotina" as const } };

    expect(Occurrence.record(rotina).atribuivelAPessoa).toBe(false);
    expect(Occurrence.record({ ...rotina, atribuivel: true }).atribuivelAPessoa).toBe(true);
  });

  it("recusa descrição em branco e gravidade informativa digitada", () => {
    expect(() => Occurrence.record({ ...input, descricao: "   " })).toThrow(
      "Descrição obrigatória.",
    );
    expect(() => Occurrence.record({ ...input, gravidade: "info" })).toThrow(
      "Gravidade informativa vem do tipo de ocorrência.",
    );
  });
});

describe("Occurrence.rectify", () => {
  const correction = {
    typeId: RECTIFICATION_TYPE_ID,
    gravidade: "info" as const,
    descricao: "  Era no vizinho  ",
    dataOcorrencia: 1_700_100_000_000,
    photoStorageIds: [],
  };

  it("devolve uma ocorrência nova que aponta para a original", () => {
    const original = stored();

    const rectification = Occurrence.rectify(original, correction);

    expect(rectification).not.toBe(original);
    expect(rectification.id).toBeUndefined();
    expect(rectification.originalId).toBe(OCCURRENCE_ID);
    expect(rectification.toDocument()).toMatchObject({
      dog_id: DOG_ID,
      pessoa_id: PEOPLE_ID,
      pessoa_snapshot: { nome_completo: "Paula" },
      bairro_id: BAIRRO_ID,
      local_descricao: "Quintal",
      descricao: "Era no vizinho",
      occurrence_type_id: RECTIFICATION_TYPE_ID,
      atribuivel_a_pessoa: false,
      gravidade: "info",
    });
  });

  it("não altera a original", () => {
    const original = stored();
    const before = original.toDocument();

    Occurrence.rectify(original, correction);

    expect(original.toDocument()).toEqual(before);
  });

  it("recusa correção sem descrição", () => {
    expect(() => Occurrence.rectify(stored(), { ...correction, descricao: " " })).toThrow(
      "Descrição da retificação obrigatória.",
    );
  });
});

describe("Occurrence.fromPublicReport", () => {
  it("leva o texto como chegou e as fotos sem tipo", () => {
    const occurrence = Occurrence.fromPublicReport({
      typeId: TYPE_ID,
      gravidade: "media",
      descricao: " relato ",
      dataOcorrencia: 1,
      photoStorageIds: [STORAGE_ID],
    });

    expect(occurrence.toDocument()).toMatchObject({
      descricao: " relato ",
      atribuivel_a_pessoa: false,
    });
    expect(occurrence.photos[0]?.toDocument()).toEqual({ storage_id: STORAGE_ID });
  });
});

describe("documentos de Occurrence", () => {
  it("fromDocument → toDocument não perde nada", () => {
    const document: OccurrenceDocument = {
      ...Occurrence.record(input).toDocument(),
      original_id: OCCURRENCE_ID,
      adoption_payload: {
        data_adocao: 1,
        numero_termo_adocao: "T-1",
        condicoes_adocao: "ok",
        responsavel_ong_user_id: "users_1" as Id<"users">,
        confirmou_documentos: true,
        confirmou_orientacoes: true,
      },
    };

    expect(Occurrence.fromDocument(document).toDocument()).toEqual(document);
    const photo: OccurrencePhotoDocument = { storage_id: STORAGE_ID, descricao: " x " };
    expect(OccurrencePhoto.fromDocument(photo).toDocument()).toEqual(photo);
  });

  it("cobrem todos os campos das tabelas", () => {
    type Sistema = "_id" | "_creationTime";

    expectTypeOf<keyof Doc<"occurrences">>().toEqualTypeOf<
      keyof OccurrenceDocument | Sistema | "organization_id" | "registrado_por" | "criado_em"
    >();
    expectTypeOf<keyof Doc<"occurrence_photos">>().toEqualTypeOf<
      | keyof OccurrencePhotoDocument
      | Sistema
      | "organization_id"
      | "occurrence_id"
      | "criado_em"
      | "criado_por"
    >();
  });
});
