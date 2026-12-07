import type { Id } from "../../_generated/dataModel";
import type { OccurrenceType } from "../entities/OccurrenceType";

/** Consulta de tipos usada pelas regras do catálogo e da ocorrência. */
export interface OccurrenceTypeLookup {
  findById(id: Id<"occurrence_types">): Promise<OccurrenceType | null>;
  /** Há outro tipo na ONG com este nome, sem diferenciar maiúsculas? */
  hasOtherWithName(nome: string, exceptId?: Id<"occurrence_types">): Promise<boolean>;
}
