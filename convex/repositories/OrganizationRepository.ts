import type { GenericDatabaseReader, GenericDatabaseWriter } from "convex/server";

import type { DataModel, Doc, Id } from "../_generated/dataModel";
import { Organization } from "../domain/entities/Organization";
import { OrganizationSettings } from "../domain/entities/OrganizationSettings";
import type { OrganizationService } from "../domain/services/OrganizationService";
import type { OrganizationSettingsService } from "../domain/services/OrganizationSettingsService";
import { notFound } from "../errors";

export type DbReader = GenericDatabaseReader<DataModel>;
export type DbWriter = GenericDatabaseWriter<DataModel>;
export type AnyDb = DbReader | DbWriter;

/**
 * Repositório do Domínio Organization (Fatia 0).
 * É a ÚNICA camada autorizada a acessar ctx.db para operações em organizações.
 *
 * Implementa OrganizationService e OrganizationSettingsService como elo final da
 * Cadeia de Responsabilidade.
 */
export class OrganizationRepository
  implements OrganizationService, OrganizationSettingsService
{
  private readonly db: AnyDb;

  constructor(db: AnyDb) {
    this.db = db;
  }

  private get writer(): DbWriter {
    return this.db as DbWriter;
  }

  // ==========================================
  // Operações de Escrita (OrganizationService)
  // ==========================================

  public async save(
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<Id<"organizations">>;
  public async save(
    settings: OrganizationSettings,
    actorId?: Id<"users">,
  ): Promise<Id<"organization_settings">>;
  public async save(
    entity: Organization | OrganizationSettings,
    actorId?: Id<"users">,
  ): Promise<Id<"organizations"> | Id<"organization_settings">> {
    if (entity instanceof Organization) {
      const doc = entity.toDocument();
      const now = Date.now();
      return await this.writer.insert("organizations", {
        ...doc,
        criado_em: now,
        criado_por: actorId,
      });
    }

    return await this.saveSettings(entity, actorId);
  }

  public async suspend(
    organizationId: Id<"organizations">,
    actorId?: Id<"users">,
  ): Promise<void> {
    const raw = await this.db.get("organizations", organizationId);
    if (!raw) {
      throw notFound("Organização");
    }

    const org = Organization.fromDocument(raw);
    org.suspend(); // Executa regra de estado na entidade

    await this.writer.patch(organizationId, {
      situacao: org.situacao,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  public async reactivate(
    organizationId: Id<"organizations">,
    actorId?: Id<"users">,
  ): Promise<void> {
    const raw = await this.db.get("organizations", organizationId);
    if (!raw) {
      throw notFound("Organização");
    }

    const org = Organization.fromDocument(raw);
    org.reactivate(); // Executa regra de estado na entidade

    await this.writer.patch(organizationId, {
      situacao: org.situacao,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  public async update(
    organizationId: Id<"organizations">,
    patch: Partial<ReturnType<Organization["toDocument"]>>,
    actorId?: Id<"users">,
  ): Promise<void> {
    await this.writer.patch(organizationId, {
      ...patch,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  // ==================================================
  // Operações de Escrita (OrganizationSettingsService)
  // ==================================================

  public async saveSettings(
    settings: OrganizationSettings,
    actorId?: Id<"users">,
  ): Promise<Id<"organization_settings">> {
    const doc = settings.toDocument();
    const now = Date.now();

    const existing = await this.db
      .query("organization_settings")
      .withIndex("by_organization", (q) =>
        q.eq("organization_id", settings.organizationId),
      )
      .unique();

    if (existing) {
      await this.writer.patch(existing._id, {
        ...doc,
        atualizado_em: now,
        atualizado_por: actorId,
      });
      return existing._id;
    }

    return await this.writer.insert("organization_settings", {
      ...doc,
      atualizado_em: now,
      atualizado_por: actorId,
    });
  }

  // ==========================================
  // Operações de Leitura (Fluxo de Leitura)
  // ==========================================

  public async findById(
    id: Id<"organizations">,
  ): Promise<Organization | null> {
    const doc = await this.db.get("organizations", id);
    if (!doc) {
      return null;
    }
    return Organization.fromDocument(doc);
  }

  public async findDocById(
    id: Id<"organizations">,
  ): Promise<Doc<"organizations"> | null> {
    return await this.db.get("organizations", id);
  }

  public async findBySlug(slug: string): Promise<Organization | null> {
    const doc = await this.db
      .query("organizations")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();

    if (!doc) {
      return null;
    }
    return Organization.fromDocument(doc);
  }

  public async findDocBySlug(
    slug: string,
  ): Promise<Doc<"organizations"> | null> {
    return await this.db
      .query("organizations")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
  }

  public async findByCnpj(cnpj: string): Promise<Organization | null> {
    const doc = await this.db
      .query("organizations")
      .withIndex("by_cnpj", (q) => q.eq("cnpj", cnpj))
      .unique();

    if (!doc) {
      return null;
    }
    return Organization.fromDocument(doc);
  }

  public async findDocByCnpj(
    cnpj: string,
  ): Promise<Doc<"organizations"> | null> {
    return await this.db
      .query("organizations")
      .withIndex("by_cnpj", (q) => q.eq("cnpj", cnpj))
      .unique();
  }

  public async listAllDocs(): Promise<Doc<"organizations">[]> {
    return await this.db.query("organizations").collect();
  }

  public async findSettingsByOrgId(
    orgId: Id<"organizations">,
  ): Promise<OrganizationSettings | null> {
    const doc = await this.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", orgId))
      .unique();

    if (!doc) {
      return null;
    }
    return OrganizationSettings.fromDocument(doc);
  }

  public async findSettingsDocByOrgId(
    orgId: Id<"organizations">,
  ): Promise<Doc<"organization_settings"> | null> {
    return await this.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", orgId))
      .unique();
  }

  public async findBairroById(
    bairroId: Id<"bairros">,
  ): Promise<Doc<"bairros"> | null> {
    return await this.db.get("bairros", bairroId);
  }
}
