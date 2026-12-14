import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { CastrationRequest } from "../entities/CastrationRequest";
import type { CastrationLookup } from "../repositories/CastrationLookup";
import type { CastrationWriter } from "../repositories/CastrationWriter";
import { CastrationValidator } from "./CastrationValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const PEOPLE_ID = "people_1" as Id<"people">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const CASTRATION_ID = "castration_requests_1" as Id<"castration_requests">;

function request(dogId?: Id<"dogs">) {
  return CastrationRequest.create(
    {
      pessoa_id: PEOPLE_ID,
      dog_id: dogId,
      animal_descricao: { especie: "cao", porte: "medio", sexo: "macho" },
    },
    1_700_000_000_000,
  );
}

/** Solicitação já gravada: carrega a própria identidade, como sai do repository. */
function stored(dogId?: Id<"dogs">) {
  return CastrationRequest.fromDocument({
    _id: CASTRATION_ID,
    pessoa_id: PEOPLE_ID,
    dog_id: dogId,
    animal_descricao: { especie: "cao", porte: "medio", sexo: "macho" },
    data_solicitacao: 1_700_000_000_000,
    status: "aguardando",
  });
}

function references(found: { person?: boolean; dog?: boolean } = {}): CastrationLookup & {
  personExists: ReturnType<typeof vi.fn>;
  dogExists: ReturnType<typeof vi.fn>;
} {
  return {
    personExists: vi.fn(() => Promise.resolve(found.person ?? true)),
    dogExists: vi.fn(() => Promise.resolve(found.dog ?? true)),
  };
}

function nextLink(): CastrationWriter & {
  save: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
} {
  return {
    save: vi.fn(() => Promise.resolve(CASTRATION_ID)),
    update: vi.fn(() => Promise.resolve()),
  };
}

describe("CastrationValidator", () => {
  it("pessoa inexistente interrompe a cadeia e não chama a etapa final", async () => {
    const next = nextLink();
    const refs = references({ person: false });

    await expect(
      new CastrationValidator(refs, next).save(ORGANIZATION_ID, request(DOG_ID), ACTOR_ID),
    ).rejects.toThrow(/pessoa/i);

    expect(refs.dogExists).not.toHaveBeenCalled();
    expect(next.save).not.toHaveBeenCalled();
  });

  it("animal inexistente interrompe a cadeia e não chama a etapa final", async () => {
    const next = nextLink();

    await expect(
      new CastrationValidator(references({ dog: false }), next).save(
        ORGANIZATION_ID,
        request(DOG_ID),
        ACTOR_ID,
      ),
    ).rejects.toThrow(/cão/i);

    expect(next.save).not.toHaveBeenCalled();
  });

  it("todas as regras passando chamam a etapa final exatamente uma vez", async () => {
    const next = nextLink();

    const result = await new CastrationValidator(references(), next).save(
      ORGANIZATION_ID,
      request(DOG_ID),
      ACTOR_ID,
    );

    expect(next.save).toHaveBeenCalledTimes(1);
    expect(result).toBe(CASTRATION_ID);
  });

  it("sem animal vinculado, só a pessoa é conferida", async () => {
    const next = nextLink();
    const refs = references();

    await new CastrationValidator(refs, next).save(ORGANIZATION_ID, request(), ACTOR_ID);

    expect(refs.personExists).toHaveBeenCalledWith(PEOPLE_ID);
    expect(refs.dogExists).not.toHaveBeenCalled();
    expect(next.save).toHaveBeenCalledTimes(1);
  });

  it("ao atualizar, a pessoa não é conferida de novo, só o animal vinculado", async () => {
    const next = nextLink();
    const refs = references();

    await new CastrationValidator(refs, next).update(stored(DOG_ID));

    expect(refs.personExists).not.toHaveBeenCalled();
    expect(refs.dogExists).toHaveBeenCalledWith(DOG_ID);
    expect(next.update).toHaveBeenCalledTimes(1);
  });

  it("ao atualizar, animal inexistente interrompe a cadeia", async () => {
    const next = nextLink();

    await expect(
      new CastrationValidator(references({ dog: false }), next).update(stored(DOG_ID)),
    ).rejects.toThrow(/cão/i);

    expect(next.update).not.toHaveBeenCalled();
  });
});
