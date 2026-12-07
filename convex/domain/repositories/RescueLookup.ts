import type { Id } from "../../_generated/dataModel";

/** Consulta usada pelas regras do resgate (referências na ONG). Implementada pelo repository. */
export interface RescueLookup {
  dogExists(id: Id<"dogs">): Promise<boolean>;
  personExists(id: Id<"people">): Promise<boolean>;
}
