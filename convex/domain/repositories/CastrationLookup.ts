import type { Id } from "../../_generated/dataModel";

/** O que as regras da castração consultam: se a pessoa e o animal existem na ONG. Implementada pelo repository. */
export interface CastrationLookup {
  personExists(id: Id<"people">): Promise<boolean>;
  dogExists(id: Id<"dogs">): Promise<boolean>;
}
