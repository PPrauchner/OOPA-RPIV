import type { Id } from "../../_generated/dataModel";

/** Consulta usada pelas regras da ocorrência (referências na ONG). Implementada pelo repository. */
export interface OccurrenceLookup {
  dogExists(id: Id<"dogs">): Promise<boolean>;
  personExists(id: Id<"people">): Promise<boolean>;
}
