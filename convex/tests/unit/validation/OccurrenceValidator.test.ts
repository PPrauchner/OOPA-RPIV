import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import { Occurrence } from "../../../domain/entities/Occurrence";
import { OccurrenceType } from "../../../domain/entities/OccurrenceType";
import type { OccurrenceWriter } from "../../../domain/repositories/OccurrenceWriter";
import { OccurrenceValidator } from "../../../domain/validation/OccurrenceValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const TYPE_ID = "occurrence_types_1" as Id<"occurrence_types">;
const OCCURRENCE_ID = "occurrences_1" as Id<"occurrences">;

function occurrence(photos: Id<"_storage">[] = []) {
  return Occurrence.record({
    dogId: "dogs_1" as Id<"dogs">,
    type: { id: TYPE_ID, categoria: "rotina", gravidadePadrao: "info" },
    descricao: "Passeio",
    dataOcorrencia: 1,
    pessoaId: "people_1" as Id<"people">,
    bairroId: "bairros_1" as Id<"bairros">,
    photoStorageIds: photos,
  });
}

function lookups(
  found: {
    type?: boolean;
    dog?: boolean;
    person?: boolean;
    bairro?: boolean;
    requerFoto?: boolean;
  } = {},
) {
  const type = OccurrenceType.fromDocument({
    nome: "Passeio",
    categoria: "rotina",
    requer_foto: found.requerFoto ?? false,
    gravidade_padrao: "info",
    ativo: found.type ?? true,
  });
  return {
    types: {
      findById: vi.fn(() => Promise.resolve(type)),
      hasOtherWithName: vi.fn(() => Promise.resolve(false)),
    },
    references: {
      dogExists: vi.fn(() => Promise.resolve(found.dog ?? true)),
      personExists: vi.fn(() => Promise.resolve(found.person ?? true)),
    },
    bairros: {
      findById: vi.fn(() => Promise.resolve(null)),
      isActive: vi.fn(() => Promise.resolve(found.bairro ?? true)),
    },
  };
}

function nextLink(): OccurrenceWriter & { save: ReturnType<typeof vi.fn> } {
  return { save: vi.fn(() => Promise.resolve(OCCURRENCE_ID)) };
}

describe("OccurrenceValidator", () => {
  it.each([
    ["tipo inativo", { type: false }, /tipo de ocorrência/i],
    ["animal inexistente", { dog: false }, /cão/i],
    ["foto exigida e ausente", { requerFoto: true }, /pelo menos uma foto/i],
    ["pessoa inexistente", { person: false }, /pessoa não encontrada/i],
    ["bairro inativo", { bairro: false }, /bairro inválido/i],
  ])("registro novo com %s não chama a etapa final", async (_, found, message) => {
    const next = nextLink();

    await expect(
      new OccurrenceValidator(lookups(found), next, { newRecord: true }).save(
        ORGANIZATION_ID,
        occurrence(),
        ACTOR_ID,
      ),
    ).rejects.toThrow(message);

    expect(next.save).not.toHaveBeenCalled();
  });

  it("todas as regras passando chamam a etapa final exatamente uma vez", async () => {
    const next = nextLink();

    const result = await new OccurrenceValidator(lookups({ requerFoto: true }), next, {
      newRecord: true,
    }).save(ORGANIZATION_ID, occurrence(["storage_1" as Id<"_storage">]), ACTOR_ID);

    expect(result).toBe(OCCURRENCE_ID);
    expect(next.save).toHaveBeenCalledTimes(1);
  });

  it("registro derivado não confere de novo foto, pessoa e bairro", async () => {
    const next = nextLink();
    const fakes = lookups({ requerFoto: true, person: false, bairro: false });

    await new OccurrenceValidator(fakes, next, { newRecord: false }).save(
      ORGANIZATION_ID,
      occurrence(),
      ACTOR_ID,
    );

    expect(fakes.references.personExists).not.toHaveBeenCalled();
    expect(fakes.bairros.isActive).not.toHaveBeenCalled();
    expect(next.save).toHaveBeenCalledTimes(1);
  });
});
