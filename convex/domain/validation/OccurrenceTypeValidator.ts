import type { Id } from "../../_generated/dataModel";
import type { OccurrenceType } from "../entities/OccurrenceType";
import type { OccurrenceTypeLookup } from "../repositories/OccurrenceTypeLookup";
import type { OccurrenceTypeWriter } from "../repositories/OccurrenceTypeWriter";
import type { DataValidator } from "./DataValidator";
import {
  occurrenceTypeDataValidator,
  type OccurrenceTypeRulesInput,
} from "./occurrenceTypeDataValidator";

/**
 * «validator» Elo da cadeia de escrita do tipo de ocorrência.
 *
 * O nome único é conferido ao cadastrar e ao editar. Ativar ou desativar não
 * mexe no nome, então passa direto.
 */
export class OccurrenceTypeValidator implements OccurrenceTypeWriter {
  private readonly rules: DataValidator<OccurrenceTypeRulesInput>;

  private readonly next: OccurrenceTypeWriter;

  constructor(types: OccurrenceTypeLookup, next: OccurrenceTypeWriter) {
    this.rules = occurrenceTypeDataValidator(types);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    type: OccurrenceType,
    actorId: Id<"users">,
  ): Promise<Id<"occurrence_types">> {
    await this.rules.validate({ type });
    return await this.next.save(organizationId, type, actorId);
  }

  async update(type: OccurrenceType, actorId: Id<"users">): Promise<void> {
    await this.rules.validate({ type });
    await this.next.update(type, actorId);
  }

  async updateStatus(type: OccurrenceType, actorId: Id<"users">): Promise<void> {
    await this.next.updateStatus(type, actorId);
  }
}
