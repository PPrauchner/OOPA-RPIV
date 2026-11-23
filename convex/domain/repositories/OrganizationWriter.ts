import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";

/**
 * Contrato comum da cadeia de escrita da ONG.
 *
 * `OrganizationValidator` e `OrganizationRepository` implementam esta mesma
 * interface: a controladora só conhece o primeiro elo e chama `save`/`update`.
 * Cada elo faz a sua parte e entrega ao próximo (Cadeia de Responsabilidade,
 * PRD #147).
 */
export interface OrganizationWriter {
  save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">>;
  update(
    id: Id<"organizations">,
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<void>;
}
