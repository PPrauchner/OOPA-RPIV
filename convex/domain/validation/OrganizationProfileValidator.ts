import type { Id } from "../../_generated/dataModel";
import type { OrganizationProfile } from "../entities/OrganizationProfile";
import type { BairroLookup } from "../services/BairroLookup";
import type { OrganizationProfileService } from "../services/OrganizationProfileService";
import type { OrganizationLookup } from "../services/OrganizationService";
import type { DataValidator } from "./DataValidator";
import {
  ORGANIZATION_PROFILE_RULES_CHAIN,
  type OrganizationRulesContext,
} from "./organizationDataValidator";

/**
 * «validator» Elo da cadeia de escrita da ficha da ONG: o CNPJ da ficha não
 * pode ser o de outra ONG, e o bairro precisa estar ativo. Se passar, entrega
 * ao próximo elo (`OrganizationProfileRepository`).
 */
export class OrganizationProfileValidator implements OrganizationProfileService {
  private readonly lookups: { organizations: OrganizationLookup; bairros: BairroLookup };
  private readonly rules: DataValidator<OrganizationRulesContext>;
  private readonly next: OrganizationProfileService;

  constructor(
    lookups: { organizations: OrganizationLookup; bairros: BairroLookup },
    next: OrganizationProfileService,
  ) {
    this.lookups = lookups;
    this.rules = ORGANIZATION_PROFILE_RULES_CHAIN;
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    profile: OrganizationProfile,
    actorId: Id<"users">,
  ): Promise<Id<"organization_settings">> {
    await this.rules.validateAll({
      cnpj: profile.cnpj,
      bairro: profile.bairro,
      ownId: organizationId,
      organizations: this.lookups.organizations,
      bairros: this.lookups.bairros,
    });
    return await this.next.save(organizationId, profile, actorId);
  }
}
