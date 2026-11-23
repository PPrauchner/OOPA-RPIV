import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { Dog } from "../entities/Dog";
import type { DogLookup } from "../repositories/DogLookup";
import type { DogWriter } from "../repositories/DogWriter";
import { DogUniqueMicrochipDataValidator } from "./dogDataValidator";
import { DogValidator } from "./DogValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const OTHER_DOG_ID = "dogs_2" as Id<"dogs">;

const base = {
  nome: "Pipoca",
  especie: "cao",
  sexo: "femea",
  porte: "medio",
  castrado: false,
  vacinas_em_dia: false,
} as const;

/** Animal novo: ainda sem identidade. */
function dog(microchip?: string) {
  return Dog.create({ ...base, microchip });
}

/** Animal já gravado: carrega a própria identidade, como sai do repository. */
function stored(microchip?: string) {
  return Dog.fromDocument({ ...base, _id: DOG_ID, status_atual: "na_ong", microchip });
}

function lookup(
  found: Id<"dogs"> | null = null,
  personFound: boolean = true,
): DogLookup & {
  findIdByMicrochip: ReturnType<typeof vi.fn>;
  personExists: ReturnType<typeof vi.fn>;
} {
  return {
    findIdByMicrochip: vi.fn(() => Promise.resolve(found)),
    personExists: vi.fn(() => Promise.resolve(personFound)),
  };
}

function nextLink(): DogWriter & {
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

  it("editar a ficha não consulta o microchip: dado antigo não impede a edição", async () => {
    const next = nextLink();
    const dogs = lookup(OTHER_DOG_ID);
    const edited = stored("123456789012345");

    await new DogValidator(dogs, next).update(edited, ACTOR_ID);

    expect(dogs.findIdByMicrochip).not.toHaveBeenCalled();
    expect(next.update).toHaveBeenCalledTimes(1);
    expect(next.update).toHaveBeenCalledWith(edited, ACTOR_ID);
  });

  it("mudar a situação entrega ao próximo elo, sem consultar o microchip", async () => {
    const next = nextLink();
    const dogs = lookup(OTHER_DOG_ID);
    const current = stored("123456789012345");

    await new DogValidator(dogs, next).updateStatus(current, ACTOR_ID);

    expect(dogs.findIdByMicrochip).not.toHaveBeenCalled();
    expect(next.updateStatus).toHaveBeenCalledTimes(1);
    expect(next.updateStatus).toHaveBeenCalledWith(current, ACTOR_ID);
  });

  it("recusa guardião que não existe na ONG ativa", async () => {
    const next = nextLink();
    const dogs = lookup(null, false);
    const current = stored();
    current.transferCustody("people_invalida" as Id<"people">, {
      em: Date.now(),
      tipo: "Adoção",
    });

    await expect(new DogValidator(dogs, next).update(current, ACTOR_ID)).rejects.toThrow(
      "Pessoa não encontrada.",
    );
    expect(next.update).not.toHaveBeenCalled();
  });
});

describe("DogUniqueMicrochipDataValidator", () => {
  it("um animal já gravado não conflita com o próprio microchip", async () => {
    const rule = new DogUniqueMicrochipDataValidator(lookup(DOG_ID));

    await expect(rule.validate({ dog: stored("123456789012345") })).resolves.toBeUndefined();
  });

  it("o microchip de outro animal conflita", async () => {
    const rule = new DogUniqueMicrochipDataValidator(lookup(OTHER_DOG_ID));

    await expect(rule.validate({ dog: stored("123456789012345") })).rejects.toThrow(
      "Já existe um animal com este microchip.",
    );
  });
});
