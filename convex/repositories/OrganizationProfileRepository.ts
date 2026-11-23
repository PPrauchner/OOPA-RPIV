import type { Id } from "../_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import { OrganizationProfile } from "../domain/entities/OrganizationProfile";
import type { OrganizationProfileWriter } from "../domain/repositories/OrganizationProfileWriter";

export type OrganizationProfileRecord = {
  id: Id<"organization_settings">;
  profile: OrganizationProfile;
  atualizadoEm?: number;
};

/**
 * «repository» Único ponto que lê e grava `organization_settings`. Recebe o
 * `db` escopado da ONG ativa (regra 1 do PRD #147).
 */
export class OrganizationProfileRepository implements OrganizationProfileWriter {
  private readonly db: DatabaseReader | DatabaseWriter;

  constructor(db: DatabaseReader | DatabaseWriter) {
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
    const writer = this.writer();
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

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("OrganizationProfileRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
