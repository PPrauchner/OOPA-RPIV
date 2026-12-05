import type { Id } from "../../_generated/dataModel";

/**
 * Consulta de bairro usada pelas regras de outros domínios. Implementado por
 * `BairroRepository` (a fatia de Pessoas + bairros completa esse repository).
 */
export interface BairroLookup {
  isActive(id: Id<"bairros">): Promise<boolean>;
}
