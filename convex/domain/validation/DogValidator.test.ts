import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { Dog } from "../entities/Dog";
import type { DogLookup, DogService } from "../services/DogService";
import { DogValidator } from "./DogValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const OTHER_DOG_ID = "dogs_2" as Id<"dogs">;

function dog(microchip?: string) {
  return Dog.create({
    nome: "Pipoca",
    especie: "cao",
    sexo: "femea",
    porte: "medio",
    castrado: false,
    vacinas_em_dia: false,
    microchip,
  });
}

function lookup(found: Id<"dogs"> | null = null): DogLookup & {
  findIdByMicrochip: ReturnType<typeof vi.fn>;
} {
  return { findIdByMicrochip: vi.fn(() => Promise.resolve(found)) };
}

function nextLink(): DogService & {
  save: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  updateStatus: ReturnType<typeof vi.fn>;
} {
  return {
    save: vi.fn(() => Promise.resolve(DOG_ID)),
    update: vi.fn(() => Promise.resolve()),
    updateStatus: vi.fn(() => Promise.resolve()),
  };
}

describe("DogValidator", () => {
  it("microchip já usado na ONG interrompe a cadeia e não chama a etapa final", async () => {
    const next = nextLink();

    await expect(
      new DogValidator(lookup(OTHER_DOG_ID), next).save(
        ORGANIZATION_ID,
        dog("123456789012345"),
        ACTOR_ID,
      ),
    ).rejects.toThrow("Já existe um animal com este microchip.");

    expect(next.save).not.toHaveBeenCalled();
  });

  it("todas as regras passando chamam a etapa final exatamente uma vez", async () => {
    const next = nextLink();

    const result = await new DogValidator(lookup(), next).save(
      ORGANIZATION_ID,
      dog("123456789012345"),
      ACTOR_ID,
    );

    expect(next.save).toHaveBeenCalledTimes(1);
    expect(result).toBe(DOG_ID);
  });

  it("animal sem microchip não consulta o banco", async () => {
    const next = nextLink();
    const dogs = lookup(OTHER_DOG_ID);

    await new DogValidator(dogs, next).save(ORGANIZATION_ID, dog(), ACTOR_ID);

    expect(dogs.findIdByMicrochip).not.toHaveBeenCalled();
    expect(next.save).toHaveBeenCalledTimes(1);
  });

  it("na edição, o próprio animal não conta como microchip duplicado", async () => {
    const next = nextLink();

    await new DogValidator(lookup(DOG_ID), next).update(
      DOG_ID,
      dog("123456789012345"),
      ACTOR_ID,
    );

    expect(next.update).toHaveBeenCalledTimes(1);
  });

  it("na edição, o microchip de outro animal interrompe a cadeia", async () => {
    const next = nextLink();

    await expect(
      new DogValidator(lookup(OTHER_DOG_ID), next).update(
        DOG_ID,
        dog("123456789012345"),
        ACTOR_ID,
      ),
    ).rejects.toThrow("Já existe um animal com este microchip.");

    expect(next.update).not.toHaveBeenCalled();
  });

  it("mudar a situação entrega ao próximo elo, sem consultar o banco", async () => {
    const next = nextLink();
    const dogs = lookup(OTHER_DOG_ID);

    await new DogValidator(dogs, next).updateStatus(DOG_ID, dog("123456789012345"), ACTOR_ID);

    expect(dogs.findIdByMicrochip).not.toHaveBeenCalled();
    expect(next.updateStatus).toHaveBeenCalledTimes(1);
  });
});
