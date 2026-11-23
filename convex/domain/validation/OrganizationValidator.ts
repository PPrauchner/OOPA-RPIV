import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";
import type { OrganizationLookup } from "../repositories/OrganizationLookup";
import type { OrganizationWriter } from "../repositories/OrganizationWriter";
import type { DataValidator } from "./DataValidator";
import { organizationDataValidator, type OrganizationRulesInput } from "./organizationDataValidator";

/**
 * «validator» Elo da cadeia de escrita da ONG.
 *
 * Recebe a entidade já válida em formato, confere as regras que dependem do
 * banco (cadeia `organizationDataValidator`) e, se passar, entrega ao próximo
 * elo — em produção, o `OrganizationRepository`. Se uma regra falha, lança o
 * `DomainError` e o próximo elo nunca é chamado: nada é gravado.
 */
export class OrganizationValidator implements OrganizationWriter {
  private readonly rules: DataValidator<OrganizationRulesInput>;
  private readonly next: OrganizationWriter;

  constructor(organizations: OrganizationLookup, next: OrganizationWriter) {
    this.rules = organizationDataValidator(organizations);
    this.next = next;
  }

  async save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">> {
    await this.rules.validate({ slug: organization.slug, cnpj: organization.cnpj });
    return await this.next.save(organization, actorId);
  }

  async update(
    id: Id<"organizations">,
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<void> {
    await this.rules.validate({ slug: organization.slug, cnpj: organization.cnpj, ownId: id });
    await this.next.update(id, organization, actorId);
  }
}
