import type { Id } from "../../_generated/dataModel";
import type { OrganizationSettings } from "../entities/OrganizationSettings";

/**
 * Contrato comum («service») para a Cadeia de Responsabilidade do domínio OrganizationSettings.
 * Implementado tanto pelo OrganizationSettingsValidator quanto pelo OrganizationRepository.
 */
export interface OrganizationSettingsService {
  /**
   * Salva ou atualiza a ficha cadastral/configurações da organização.
   */
  save(settings: OrganizationSettings, actorId?: Id<"users">): Promise<Id<"organization_settings">>;
}
