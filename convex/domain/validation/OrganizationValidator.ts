import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";
import type { BairroLookup } from "../repositories/BairroLookup";
import type { OrganizationLookup } from "../repositories/OrganizationLookup";
import type { OrganizationWriter } from "../repositories/OrganizationWriter";
import type { DataValidator } from "./DataValidator";
import { organizationDataValidator, type OrganizationRulesInput } from "./organizationDataValidator";

/**
 * «validator» Elo da cadeia de escrita do agregado Organization.
 *
 * Recebe o agregado já válido em formato, confere as regras que dependem do
 * banco e, se passar, entrega ao próximo elo — em produção, o
 * `OrganizationRepository`. Se uma regra falha, lança o `DomainError` e o
 * próximo elo nunca é chamado: nada é gravado.
 *
 * Só confere o que a operação muda: a raiz (slug e CNPJ únicos) e a ficha
 * (CNPJ da ficha não é o de outra ONG, bairro ativo) têm regras próprias.
 */
export class OrganizationValidator implements OrganizationWriter {
  private readonly rootRules: DataValidator<OrganizationRulesInput>;
  private readonly profileRules: DataValidator<OrganizationRulesInput>;
  private readonly next: OrganizationWriter;

  constructor(organizations: OrganizationLookup, bairros: BairroLookup, next: OrganizationWriter) {
    this.rootRules = organizationDataValidator(organizations);
    this.profileRules = organizationDataValidator(organizations, bairros);
    this.next = next;
  }

  async save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">> {
    await this.validateRoot(organization);
    await this.validateProfile(organization);
    return await this.next.save(organization, actorId);
  }

  async update(organization: Organization, actorId?: Id<"users">): Promise<void> {
    const changes = organization.changes();
    if (changes.organization) {
      await this.validateRoot(organization);
    }
    if (changes.profile) {
      await this.validateProfile(organization);
    }
    await this.next.update(organization, actorId);
  }

  private async validateRoot(organization: Organization): Promise<void> {
    await this.rootRules.validate({
      slug: organization.slug,
      cnpj: organization.cnpj,
      ownId: organization.id,
    });
  }

  private async validateProfile(organization: Organization): Promise<void> {
    const profile = organization.profile;
    if (!profile) {
      return;
    }
    await this.profileRules.validate({
      cnpj: profile.cnpj,
      bairroId: profile.bairroId,
      ownId: organization.id,
    });
  }
}
