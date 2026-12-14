import type { Id } from "../../_generated/dataModel";
import type { OccurrenceType } from "../entities/OccurrenceType";

/** Contrato comum da cadeia de escrita do tipo de ocorrência. */
export interface OccurrenceTypeWriter {
  save(
    organizationId: Id<"organizations">,
    type: OccurrenceType,
    actorId: Id<"users">,
  ): Promise<Id<"occurrence_types">>;
  /** Grava nome e configuração de um tipo carregado. */
  update(type: OccurrenceType, actorId: Id<"users">): Promise<void>;
  /** Grava só se o tipo está ativo. */
  updateStatus(type: OccurrenceType, actorId: Id<"users">): Promise<void>;
}
