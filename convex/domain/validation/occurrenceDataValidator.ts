import { notFound, validationError } from "../../errors";
import type { Occurrence } from "../entities/Occurrence";
import type { BairroLookup } from "../repositories/BairroLookup";
import type { OccurrenceLookup } from "../repositories/OccurrenceLookup";
import type { OccurrenceTypeLookup } from "../repositories/OccurrenceTypeLookup";
import { DataValidator } from "./DataValidator";

export type OccurrenceRulesInput = { occurrence: Occurrence };

export type OccurrenceRuleLookups = {
  types: OccurrenceTypeLookup;
  references: OccurrenceLookup;
  bairros: BairroLookup;
};

/** O tipo existe na ONG e está ativo. */
export class OccurrenceActiveTypeDataValidator extends DataValidator<OccurrenceRulesInput> {
  private readonly types: OccurrenceTypeLookup;

  constructor(types: OccurrenceTypeLookup) {
    super();
    this.types = types;
  }

  protected async handle({ occurrence }: OccurrenceRulesInput): Promise<void> {
    const type = await this.types.findById(occurrence.occurrenceTypeId);
    if (!type?.ativo) {
      throw notFound("Tipo de ocorrência");
    }
  }
}

/** O animal, se houver, existe na ONG. */
export class OccurrenceExistingDogDataValidator extends DataValidator<OccurrenceRulesInput> {
  private readonly references: OccurrenceLookup;

  constructor(references: OccurrenceLookup) {
    super();
    this.references = references;
  }

  protected async handle({ occurrence }: OccurrenceRulesInput): Promise<void> {
    if (occurrence.dogId && !(await this.references.dogExists(occurrence.dogId))) {
      throw notFound("Cão");
    }
  }
}

/** Tipo que exige foto não aceita ocorrência sem nenhuma. */
export class OccurrenceRequiredPhotoDataValidator extends DataValidator<OccurrenceRulesInput> {
  private readonly types: OccurrenceTypeLookup;

  constructor(types: OccurrenceTypeLookup) {
    super();
    this.types = types;
  }

  protected async handle({ occurrence }: OccurrenceRulesInput): Promise<void> {
    const type = await this.types.findById(occurrence.occurrenceTypeId);
    if (type?.requerFoto && occurrence.photos.length === 0) {
      throw validationError("Este tipo exige pelo menos uma foto.");
    }
  }
}

/** A pessoa fotografada na ocorrência existe na ONG. */
export class OccurrenceExistingPersonDataValidator extends DataValidator<OccurrenceRulesInput> {
  private readonly references: OccurrenceLookup;

  constructor(references: OccurrenceLookup) {
    super();
    this.references = references;
  }

  protected async handle({ occurrence }: OccurrenceRulesInput): Promise<void> {
    if (occurrence.pessoaId && !(await this.references.personExists(occurrence.pessoaId))) {
      throw validationError("Pessoa não encontrada para snapshot.");
    }
  }
}

/** O bairro, se informado, existe e está ativo. */
export class OccurrenceActiveBairroDataValidator extends DataValidator<OccurrenceRulesInput> {
  private readonly bairros: BairroLookup;

  constructor(bairros: BairroLookup) {
    super();
    this.bairros = bairros;
  }

  protected async handle({ occurrence }: OccurrenceRulesInput): Promise<void> {
    if (occurrence.bairroId && !(await this.bairros.isActive(occurrence.bairroId))) {
      throw validationError("Bairro inválido ou inativo.");
    }
  }
}

/**
 * Fábrica da cadeia de regras da ocorrência.
 *
 * Tipo e animal valem para toda ocorrência. Foto, pessoa e bairro só são
 * conferidos no registro digitado agora (`newRecord`): retificação e conversão
 * de denúncia repetem dados já gravados, e um bairro desativado depois não pode
 * impedir a correção.
 */
export function occurrenceDataValidator(
  lookups: OccurrenceRuleLookups,
  options: { newRecord: boolean },
): DataValidator<OccurrenceRulesInput> {
  const type = new OccurrenceActiveTypeDataValidator(lookups.types);
  const dog = type.setNext(new OccurrenceExistingDogDataValidator(lookups.references));
  if (options.newRecord) {
    dog
      .setNext(new OccurrenceRequiredPhotoDataValidator(lookups.types))
      .setNext(new OccurrenceExistingPersonDataValidator(lookups.references))
      .setNext(new OccurrenceActiveBairroDataValidator(lookups.bairros));
  }
  return type;
}
