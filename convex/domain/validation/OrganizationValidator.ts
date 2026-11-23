import type { Id } from "../../_generated/dataModel";
import type { OrganizationRepository } from "../../repositories/OrganizationRepository";
import type { Organization } from "../entities/Organization";
import type { OrganizationSettings } from "../entities/OrganizationSettings";
import type { OrganizationService } from "../services/OrganizationService";
import type { OrganizationSettingsService } from "../services/OrganizationSettingsService";
import { organizationDataValidator } from "./organizationDataValidator";

/**
 * Validador de Camada do Domínio Organization («validator»).
 * Implementa OrganizationService como elo intermediário da Cadeia de Responsabilidade:
 *
 * Controller → OrganizationValidator → OrganizationRepository → Banco
 */
export class OrganizationValidator implements OrganizationService {
  private readonly next: OrganizationService;
  private readonly repository: OrganizationRepository;

  constructor(
    next: OrganizationService,
    repository: OrganizationRepository,
  ) {
    this.next = next;
    this.repository = repository;
  }

  public async save(
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<Id<"organizations">> {
    // Executa as regras de validação contextuais de plataforma
    const validator = organizationDataValidator(this.repository, "platform_create");
    await validator.validate(organization.toDocument());

    // Se passar com sucesso, delega para o próximo elo (Repository)
    return await this.next.save(organization, actorId);
  }

  public async suspend(
    organizationId: Id<"organizations">,
    actorId?: Id<"users">,
  ): Promise<void> {
    return await this.next.suspend(organizationId, actorId);
  }

  public async reactivate(
    organizationId: Id<"organizations">,
    actorId?: Id<"users">,
  ): Promise<void> {
    return await this.next.reactivate(organizationId, actorId);
  }
}

/**
 * Validador de Camada do Domínio OrganizationSettings («validator»).
 * Implementa OrganizationSettingsService como elo intermediário da Cadeia de Responsabilidade:
 *
 * Controller → OrganizationSettingsValidator → OrganizationRepository → Banco
 */
export class OrganizationSettingsValidator implements OrganizationSettingsService {
  private readonly next: OrganizationSettingsService;
  private readonly repository: OrganizationRepository;

  constructor(
    next: OrganizationSettingsService,
    repository: OrganizationRepository,
  ) {
    this.next = next;
    this.repository = repository;
  }

  public async save(
    settings: OrganizationSettings,
    actorId?: Id<"users">,
  ): Promise<Id<"organization_settings">> {
    const validator = organizationDataValidator(this.repository, "settings_update", {
      excludeOrgId: settings.organizationId,
    });
    await validator.validate(settings.toDocument());

    return await this.next.save(settings, actorId);
  }
}
