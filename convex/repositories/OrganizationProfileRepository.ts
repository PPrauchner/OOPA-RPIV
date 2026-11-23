import type { Id } from "../_generated/dataModel";
import { OrganizationProfile } from "../domain/entities/OrganizationProfile";
import type { OrganizationProfileService } from "../domain/services/OrganizationProfileService";
import { type DbReader, type DbWriter, requireWriter } from "./database";

export type OrganizationProfileRecord = {
  id: Id<"organization_settings">;
  profile: OrganizationProfile;
  atualizadoEm?: number;
};

/**
 * «repository» Único ponto que lê e grava `organization_settings`. Recebe o
 * `db` escopado da ONG ativa (regra 1 do PRD #147).
 */
export class OrganizationProfileRepository implements OrganizationProfileService {
  private readonly db: DbReader | DbWriter;

  constructor(db: DbReader | DbWriter) {
    this.db = db;
  }

  async findByOrganization(
    organizationId: Id<"organizations">,
  ): Promise<OrganizationProfileRecord | null> {
    const document = await this.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .unique();
    if (!document) {
      return null;
    }
    return {
      id: document._id,
      profile: OrganizationProfile.fromDocument(document),
      atualizadoEm: document.atualizado_em,
    };
  }

  /** Uma linha por ONG: cria na primeira vez, atualiza nas seguintes. */
  async save(
    organizationId: Id<"organizations">,
    profile: OrganizationProfile,
    actorId: Id<"users">,
  ): Promise<Id<"organization_settings">> {
    const writer = requireWriter(this.db, "OrganizationProfileRepository");
    const payload = {
      organization_id: organizationId,
      ...profile.toDocument(),
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    };
    const existing = await this.findByOrganization(organizationId);
    if (existing) {
      await writer.patch(existing.id, payload);
      return existing.id;
    }
    return await writer.insert("organization_settings", payload);
  }
}
