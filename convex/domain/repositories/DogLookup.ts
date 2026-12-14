import type { Id } from "../../_generated/dataModel";
import type { Microchip } from "../valueObjects/Microchip";

/** Consulta usada pela regra de unicidade, sempre limitada à ONG ativa. Implementada pelo repository. */
export interface DogLookup {
  findIdByMicrochip(microchip: Microchip): Promise<Id<"dogs"> | null>;
}
