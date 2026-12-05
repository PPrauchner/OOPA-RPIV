import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";

/**
 * Contrato comum da cadeia de escrita da ONG.
 *
 * `OrganizationValidator` e `OrganizationRepository` implementam esta mesma
 * interface: a controladora só conhece o primeiro elo e chama `save`/`update`.
 * Cada elo faz a sua parte e entrega ao próximo (Cadeia de Responsabilidade,
 * PRD #147).
 *
 * `save` grava uma ONG nova e devolve a identidade que o banco deu a ela;
 * `update` grava uma ONG carregada, identificada pelo próprio `organization.id`.
 */
export interface OrganizationWriter {
  save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">>;
  update(organization: Organization, actorId?: Id<"users">): Promise<void>;
}
