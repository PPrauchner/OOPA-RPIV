import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import { OccurrenceType } from "../../../domain/entities/OccurrenceType";
import { OccurrenceTypeValidator } from "../../../domain/validation/OccurrenceTypeValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const TYPE_ID = "occurrence_types_1" as Id<"occurrence_types">;

const type = OccurrenceType.fromDocument({
  _id: TYPE_ID,
  nome: "Passeio",
  categoria: "rotina",
  requer_foto: false,
  gravidade_padrao: "info",
  ativo: true,
});

function lookup(duplicated: boolean) {
  return {
    findById: vi.fn(() => Promise.resolve(type)),
    hasOtherWithName: vi.fn(() => Promise.resolve(duplicated)),
  };
}

function nextLink() {
  return {
    save: vi.fn(() => Promise.resolve(TYPE_ID)),
    update: vi.fn(() => Promise.resolve()),
    updateStatus: vi.fn(() => Promise.resolve()),
  };
}

describe("OccurrenceTypeValidator", () => {
  it("nome repetido não chama a etapa final, ao cadastrar nem ao editar", async () => {
    const next = nextLink();
    const validator = new OccurrenceTypeValidator(lookup(true), next);

    await expect(validator.save(ORGANIZATION_ID, type, ACTOR_ID)).rejects.toThrow(
      "Já existe um tipo com este nome.",
    );
    await expect(validator.update(type, ACTOR_ID)).rejects.toThrow(
      "Já existe um tipo com este nome.",
    );

    expect(next.save).not.toHaveBeenCalled();
    expect(next.update).not.toHaveBeenCalled();
  });

  it("nome livre chama a etapa final uma vez, ignorando o próprio tipo", async () => {
    const next = nextLink();
    const types = lookup(false);

    await new OccurrenceTypeValidator(types, next).update(type, ACTOR_ID);

    expect(types.hasOtherWithName).toHaveBeenCalledWith("Passeio", TYPE_ID);
    expect(next.update).toHaveBeenCalledTimes(1);
  });

  it("ativar ou desativar não confere o nome", async () => {
    const next = nextLink();

    await new OccurrenceTypeValidator(lookup(true), next).updateStatus(type, ACTOR_ID);

    expect(next.updateStatus).toHaveBeenCalledTimes(1);
  });
});
