import { conflict } from "../../errors";
import type { OccurrenceType } from "../entities/OccurrenceType";
import type { OccurrenceTypeLookup } from "../repositories/OccurrenceTypeLookup";
import { DataValidator } from "./DataValidator";

export type OccurrenceTypeRulesInput = { type: OccurrenceType };

/** Dois tipos da mesma ONG não podem ter o mesmo nome. */
export class OccurrenceTypeUniqueNameDataValidator extends DataValidator<OccurrenceTypeRulesInput> {
  private readonly types: OccurrenceTypeLookup;

  constructor(types: OccurrenceTypeLookup) {
    super();
    this.types = types;
  }

  protected async handle({ type }: OccurrenceTypeRulesInput): Promise<void> {
    if (await this.types.hasOtherWithName(type.nome, type.id)) {
      throw conflict("Já existe um tipo com este nome.");
    }
  }
}

export function occurrenceTypeDataValidator(
  types: OccurrenceTypeLookup,
): DataValidator<OccurrenceTypeRulesInput> {
  return new OccurrenceTypeUniqueNameDataValidator(types);
}
