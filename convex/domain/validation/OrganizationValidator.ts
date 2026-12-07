import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";
import type { OrganizationLookup, OrganizationService } from "../services/OrganizationService";
import type { DataValidator } from "./DataValidator";
import {
  ORGANIZATION_RULES_CHAIN,
  type OrganizationRulesContext,
} from "./organizationDataValidator";

/**
 * «validator» Elo da cadeia de escrita da ONG.
 *
 * Recebe a entidade já válida em formato, confere as regras que dependem do
 * banco (cadeia `ORGANIZATION_RULES_CHAIN`) e, se passar, entrega ao próximo
 * elo — em produção, o `OrganizationRepository`. Se uma regra falha, lança
 * `ValidationException` e o próximo elo nunca é chamado: nada é gravado.
 */
export class OrganizationValidator implements OrganizationService {
  private readonly organizations: OrganizationLookup;
  private readonly rules: DataValidator<OrganizationRulesContext>;
  private readonly next: OrganizationService;

  constructor(organizations: OrganizationLookup, next: OrganizationService) {
    this.organizations = organizations;
    this.rules = ORGANIZATION_RULES_CHAIN;
    this.next = next;
  }

  async save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">> {
    await this.rules.validateAll({
      slug: organization.slug,
      cnpj: organization.cnpj,
      organizations: this.organizations,
    });
    return await this.next.save(organization, actorId);
  }

  async update(
    id: Id<"organizations">,
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<void> {
    await this.rules.validateAll({
      slug: organization.slug,
      cnpj: organization.cnpj,
      ownId: id,
      organizations: this.organizations,
    });
    await this.next.update(id, organization, actorId);
  }
}
