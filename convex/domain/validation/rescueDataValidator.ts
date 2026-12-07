import { notFound, validationError } from "../../errors";
import type { RescueRequest } from "../entities/RescueRequest";
import type { BairroLookup } from "../repositories/BairroLookup";
import type { RescueLookup } from "../repositories/RescueLookup";
import { DataValidator } from "./DataValidator";

export type RescueRulesInput = { rescue: RescueRequest };

/** O bairro, se informado, existe e está ativo. */
export class RescueActiveBairroDataValidator extends DataValidator<RescueRulesInput> {
  private readonly bairros: BairroLookup;

  constructor(bairros: BairroLookup) {
    super();
    this.bairros = bairros;
  }

  protected async handle({ rescue }: RescueRulesInput): Promise<void> {
    if (rescue.bairroId && !(await this.bairros.isActive(rescue.bairroId))) {
      throw validationError("Bairro inválido ou inativo.");
    }
  }
}

/** O animal, se informado, existe na ONG. */
export class RescueExistingDogDataValidator extends DataValidator<RescueRulesInput> {
  private readonly references: RescueLookup;

  constructor(references: RescueLookup) {
    super();
    this.references = references;
  }

  protected async handle({ rescue }: RescueRulesInput): Promise<void> {
    if (rescue.dogId && !(await this.references.dogExists(rescue.dogId))) {
      throw notFound("Cão");
    }
  }
}

/** O solicitante, se informado, existe na ONG. */
export class RescueExistingRequesterDataValidator extends DataValidator<RescueRulesInput> {
  private readonly references: RescueLookup;

  constructor(references: RescueLookup) {
    super();
    this.references = references;
  }

  protected async handle({ rescue }: RescueRulesInput): Promise<void> {
    if (rescue.solicitanteId && !(await this.references.personExists(rescue.solicitanteId))) {
      throw notFound("Pessoa");
    }
  }
}

/** Fábrica da cadeia de regras do resgate: bairro, animal e solicitante. */
export function rescueDataValidator(
  references: RescueLookup,
  bairros: BairroLookup,
): DataValidator<RescueRulesInput> {
  const bairro = new RescueActiveBairroDataValidator(bairros);
  bairro
    .setNext(new RescueExistingDogDataValidator(references))
    .setNext(new RescueExistingRequesterDataValidator(references));
  return bairro;
}
