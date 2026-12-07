import type { Id } from "../../_generated/dataModel";
import type { Occurrence } from "../entities/Occurrence";

/**
 * Contrato da cadeia de escrita da ocorrência. Só existe `save`: a ocorrência é
 * imutável, e um caminho de edição exigiria mudar esta interface.
 */
export interface OccurrenceWriter {
  save(
    organizationId: Id<"organizations">,
    occurrence: Occurrence,
    actorId: Id<"users">,
  ): Promise<Id<"occurrences">>;
}
