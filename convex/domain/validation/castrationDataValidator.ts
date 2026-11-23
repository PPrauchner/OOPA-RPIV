import { notFound } from "../../errors";
import type { CastrationRequest } from "../entities/CastrationRequest";
import type { CastrationLookup } from "../repositories/CastrationLookup";
import { DataValidator } from "./DataValidator";

export type CastrationRulesInput = { request: CastrationRequest };

/** A pessoa que pediu a castração existe na ONG. */
export class CastrationExistingPersonDataValidator extends DataValidator<CastrationRulesInput> {
  private readonly references: CastrationLookup;

  constructor(references: CastrationLookup) {
    super();
    this.references = references;
  }

  protected async handle({ request }: CastrationRulesInput): Promise<void> {
    if (!(await this.references.personExists(request.pessoaId))) {
      throw notFound("Pessoa");
    }
  }
}

/** O animal vinculado, se houver, existe na ONG. */
export class CastrationExistingDogDataValidator extends DataValidator<CastrationRulesInput> {
  private readonly references: CastrationLookup;

  constructor(references: CastrationLookup) {
    super();
    this.references = references;
  }

  protected async handle({ request }: CastrationRulesInput): Promise<void> {
    if (request.dogId && !(await this.references.dogExists(request.dogId))) {
      throw notFound("Cão");
    }
  }
}

/**
 * Fábrica da cadeia de regras de contexto da castração.
 * Ao criar, confere a pessoa e depois o animal. Ao atualizar, a pessoa não
 * muda: só o animal vinculado é conferido.
 */
export function castrationDataValidator(
  references: CastrationLookup,
  options: { includePerson: boolean },
): DataValidator<CastrationRulesInput> {
  const dog = new CastrationExistingDogDataValidator(references);
  if (!options.includePerson) {
    return dog;
  }

  const person = new CastrationExistingPersonDataValidator(references);
  person.setNext(dog);
  return person;
}
