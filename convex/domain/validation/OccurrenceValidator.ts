import type { Id } from "../../_generated/dataModel";
import type { Occurrence } from "../entities/Occurrence";
import type { OccurrenceWriter } from "../repositories/OccurrenceWriter";
import type { DataValidator } from "./DataValidator";
import {
  occurrenceDataValidator,
  type OccurrenceRuleLookups,
  type OccurrenceRulesInput,
} from "./occurrenceDataValidator";

/**
 * «validator» Elo da cadeia de escrita da ocorrência.
 *
 * Confere as regras que dependem de outros agregados e, se passar, entrega ao
 * próximo elo — em produção, o `OccurrenceRepository`. `newRecord` diz se os
 * dados foram digitados agora ou se vêm de um registro anterior (retificação,
 * conversão de denúncia). Permissão por categoria fica no controller.
 */
export class OccurrenceValidator implements OccurrenceWriter {
  private readonly rules: DataValidator<OccurrenceRulesInput>;

  private readonly next: OccurrenceWriter;

  constructor(
    lookups: OccurrenceRuleLookups,
    next: OccurrenceWriter,
    options: { newRecord: boolean },
  ) {
    this.rules = occurrenceDataValidator(lookups, options);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    occurrence: Occurrence,
    actorId: Id<"users">,
  ): Promise<Id<"occurrences">> {
    await this.rules.validate({ occurrence });
    return await this.next.save(organizationId, occurrence, actorId);
  }
}
