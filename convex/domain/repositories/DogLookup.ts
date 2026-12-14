import type { Id } from "../../_generated/dataModel";
import type { Microchip } from "../valueObjects/Microchip";

/** Consulta usada pelas regras do animal (microchip único, guardião ativo na ONG). Implementada pelo repository. */
export interface DogLookup {
  findIdByMicrochip(microchip: Microchip): Promise<Id<"dogs"> | null>;
  personExists(id: Id<"people">): Promise<boolean>;
}
