import type { Id } from "../../_generated/dataModel";
import type { Dog } from "../entities/Dog";

/**
 * Contrato comum da cadeia de escrita do animal.
 *
 * `DogValidator` e `DogRepository` implementam esta mesma interface: a
 * controladora só conhece o primeiro elo. Cada elo faz a sua parte e entrega
 * ao próximo (Cadeia de Responsabilidade, PRD #147).
 *
 * `save` grava um animal novo e devolve a identidade que o banco deu a ele;
 * `update` e `updateStatus` gravam um animal carregado, identificado pelo
 * próprio `dog.id`.
 */
export interface DogWriter {
  save(organizationId: Id<"organizations">, dog: Dog, actorId: Id<"users">): Promise<Id<"dogs">>;
  /** Grava a ficha inteira (edição) e quaisquer alterações de guarda. */
  update(dog: Dog, actorId?: Id<"users">): Promise<void>;
  /** Grava só a situação e guarda, sem tocar no resto da ficha. */
  updateStatus(dog: Dog, actorId?: Id<"users">): Promise<void>;
}
