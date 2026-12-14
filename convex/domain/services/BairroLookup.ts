import type { Doc, Id } from "../../_generated/dataModel";

/**
 * Consulta de bairro usada pelas regras de outros domínios. Implementado por
 * `BairroRepository` (a fatia de Pessoas + bairros completa esse repository).
 */
export interface BairroLookup {
  findById(id: Id<"bairros">): Promise<Doc<"bairros"> | null>;
  isActive(id: Id<"bairros">): Promise<boolean>;
}
