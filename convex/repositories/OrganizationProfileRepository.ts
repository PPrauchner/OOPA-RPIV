import type { Id } from "../_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import { Bairro } from "../domain/entities/Bairro";
import { OrganizationProfile } from "../domain/entities/OrganizationProfile";
import type { BairroLookup } from "../domain/services/BairroLookup";
import type { BairroNameLookup } from "../domain/services/BairroService";
import type { OrganizationProfileService } from "../domain/services/OrganizationProfileService";
import { PersistenceException } from "../errors";
import { BairroRepository } from "./BairroRepository";

export type OrganizationProfileRecord = {
  id: Id<"organization_settings">;
  profile: OrganizationProfile;
  atualizadoEm?: number;
};

/**
 * «repository» Único ponto que lê e grava `organization_settings`. Atua também
 * como Data Mapper entre `bairro_id` no banco e o objeto `Bairro` da entidade.
 * Recebe o `db` escopado da ONG ativa (regra 1 do PRD #147).
 */
export class OrganizationProfileRepository implements OrganizationProfileService {
  private readonly db: DatabaseReader | DatabaseWriter;
  private readonly bairros: BairroLookup & Partial<BairroNameLookup>;

  constructor(
    db: DatabaseReader | DatabaseWriter,
    bairros: BairroLookup & Partial<BairroNameLookup> = new BairroRepository(db),
  ) {
    this.db = db;
    this.bairros = bairros;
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

    const bairroDoc = document.bairro_id ? await this.bairros.findById(document.bairro_id) : null;
    const bairro = bairroDoc ? Bairro.fromDocument(bairroDoc, bairroDoc._id) : undefined;

    return {
      id: document._id,
      profile: OrganizationProfile.fromDocument(document, bairro),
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
    const bairroId = await this.resolveBairroId(organizationId, profile.bairro);
    const payload = {
      organization_id: organizationId,
      ...profile.toDocument(),
      bairro_id: bairroId,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    };
    try {
      const existing = await this.findByOrganization(organizationId);
      if (existing) {
        await writer.patch(existing.id, payload);
        return existing.id;
      }
      return await writer.insert("organization_settings", payload);
    } catch {
      throw new PersistenceException(
        "Não foi possível salvar os dados da organização. Tente novamente.",
      );
    }
  }

  private async resolveBairroId(
    organizationId: Id<"organizations">,
    bairro: Bairro | undefined,
  ): Promise<Id<"bairros"> | undefined> {
    if (!bairro) {
      return undefined;
    }
    if (bairro.id) {
      return bairro.id;
    }
    if (this.bairros.findIdByName) {
      return (await this.bairros.findIdByName(organizationId, bairro.nome)) ?? undefined;
    }
    return undefined;
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("OrganizationProfileRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
