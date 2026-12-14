import type { Id } from "../../_generated/dataModel";
import type { OrganizationProfile } from "../entities/OrganizationProfile";

/**
 * «service» Contrato comum da cadeia de escrita da ficha da ONG. Implementado
 * por `OrganizationProfileValidator` e `OrganizationProfileRepository`.
 *
 * Uma ficha por ONG: `save` cria na primeira vez e atualiza nas seguintes.
 */
export interface OrganizationProfileService {
  save(
    organizationId: Id<"organizations">,
    profile: OrganizationProfile,
    actorId: Id<"users">,
  ): Promise<Id<"organization_settings">>;
}
