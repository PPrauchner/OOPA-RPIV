import type { Id } from "../../_generated/dataModel";
import type { OrganizationProfile } from "../entities/OrganizationProfile";
import type { BairroLookup } from "../repositories/BairroLookup";
import type { OrganizationProfileWriter } from "../repositories/OrganizationProfileWriter";
import type { OrganizationLookup } from "../repositories/OrganizationLookup";
import type { DataValidator } from "./DataValidator";
import { organizationDataValidator, type OrganizationRulesInput } from "./organizationDataValidator";

/**
 * «validator» Elo da cadeia de escrita da ficha da ONG: o CNPJ da ficha não
 * pode ser o de outra ONG, e o bairro precisa estar ativo. Se passar, entrega
 * ao próximo elo (`OrganizationProfileRepository`).
 */
export class OrganizationProfileValidator implements OrganizationProfileWriter {
  private readonly rules: DataValidator<OrganizationRulesInput>;
  private readonly next: OrganizationProfileWriter;

  constructor(
    lookups: { organizations: OrganizationLookup; bairros: BairroLookup },
    next: OrganizationProfileWriter,
  ) {
    this.rules = organizationDataValidator(lookups.organizations, lookups.bairros);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    profile: OrganizationProfile,
    actorId: Id<"users">,
  ): Promise<Id<"organization_settings">> {
    await this.rules.validate({
      cnpj: profile.cnpj,
      bairroId: profile.bairroId,
      ownId: organizationId,
    });
    return await this.next.save(organizationId, profile, actorId);
  }
}
