import type { Id } from "../../_generated/dataModel";
import { conflict } from "../../errors";
import type { Dog } from "../entities/Dog";
import type { DogLookup } from "../services/DogService";
import { DataValidator } from "./DataValidator";

export type DogRulesInput = {
  dog: Dog;
  /** Na edição, o próprio animal não conta como duplicado. */
  ownId?: Id<"dogs">;
};

/**
 * Unicidade do microchip dentro da ONG (isolamento multi-tenant).
 * Presença e formato já foram conferidos pela entidade `Dog`.
 */
export class DogUniqueMicrochipDataValidator extends DataValidator<DogRulesInput> {
  private readonly dogs: DogLookup;

  constructor(dogs: DogLookup) {
    super();
    this.dogs = dogs;
  }

  protected async handle({ dog, ownId }: DogRulesInput): Promise<void> {
    if (!dog.microchip) {
      return;
    }

    const existingId = await this.dogs.findIdByMicrochip(dog.microchip);
    if (existingId && existingId !== ownId) {
      throw conflict("Já existe um animal com este microchip.");
    }
  }
}

/** Fábrica da cadeia de regras de contexto do animal. */
export function dogDataValidator(dogs: DogLookup): DataValidator<DogRulesInput> {
  return new DogUniqueMicrochipDataValidator(dogs);
}
