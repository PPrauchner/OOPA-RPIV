import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc, Id } from "../../_generated/dataModel";
import { DogPhoto, type DogPhotoDocument } from "./DogPhoto";

const DOG_ID = "dogs_1" as Id<"dogs">;
const STORAGE_ID = "storage_1" as Id<"_storage">;

describe("DogPhoto", () => {
  it("create trata a descrição: em branco vira ausente", () => {
    expect(
      DogPhoto.create({ dog_id: DOG_ID, storage_id: STORAGE_ID, descricao: "   " }).descricao,
    ).toBeUndefined();
    expect(
      DogPhoto.create({ dog_id: DOG_ID, storage_id: STORAGE_ID, descricao: " Brincando " })
        .descricao,
    ).toBe("Brincando");
  });

  it("fromDocument → toDocument não perde nada", () => {
    const document: DogPhotoDocument = {
      dog_id: DOG_ID,
      storage_id: STORAGE_ID,
      descricao: " como está no banco ",
    };

    expect(DogPhoto.fromDocument(document).toDocument()).toEqual(document);
  });

  it("documento cobre todos os campos da tabela dog_photos", () => {
    type Sistema = "_id" | "_creationTime";
    type Controle = "organization_id" | "criado_em" | "criado_por";

    expectTypeOf<keyof Doc<"dog_photos">>().toEqualTypeOf<
      keyof DogPhotoDocument | Sistema | Controle
    >();
  });
});
