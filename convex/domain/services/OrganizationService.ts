import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";

/**
 * Contrato comum («service») para a Cadeia de Responsabilidade do domínio Organization.
 * Implementado tanto pelo OrganizationValidator quanto pelo OrganizationRepository.
 */
export interface OrganizationService {
  /**
   * Salva uma nova organização.
   */
  save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">>;

  /**
   * Suspende uma organização ativa.
   */
  suspend(organizationId: Id<"organizations">, actorId?: Id<"users">): Promise<void>;

  /**
   * Reativa uma organização suspensa.
   */
  reactivate(organizationId: Id<"organizations">, actorId?: Id<"users">): Promise<void>;
}
