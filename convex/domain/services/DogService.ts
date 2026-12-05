import type { Id } from "../../_generated/dataModel";
import type { Dog } from "../entities/Dog";
import type { Microchip } from "../valueObjects/Microchip";

/**
 * «service» Contrato comum da cadeia de escrita do animal.
 *
 * `DogValidator` e `DogRepository` implementam esta mesma interface: a
 * controladora só conhece o primeiro elo. Cada elo faz a sua parte e entrega
 * ao próximo (Cadeia de Responsabilidade, PRD #147).
 */
export interface DogService {
  save(
    organizationId: Id<"organizations">,
    dog: Dog,
    actorId: Id<"users">,
  ): Promise<Id<"dogs">>;
  /** Grava a ficha inteira (edição). */
  update(id: Id<"dogs">, dog: Dog, actorId: Id<"users">): Promise<void>;
  /** Grava só a situação, sem tocar no resto da ficha. */
  updateStatus(id: Id<"dogs">, dog: Dog, actorId: Id<"users">): Promise<void>;
}

/** Consulta usada pela regra de unicidade, sempre limitada à ONG ativa. */
export interface DogLookup {
  findIdByMicrochip(microchip: Microchip): Promise<Id<"dogs"> | null>;
}
