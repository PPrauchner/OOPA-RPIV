import type { Doc, Id } from "../_generated/dataModel";
import { Organization, type OrganizationDocument } from "../domain/entities/Organization";
import type { OrganizationProfile } from "../domain/entities/OrganizationProfile";
import type { OrganizationLookup } from "../domain/repositories/OrganizationLookup";
import type { OrganizationWriter } from "../domain/repositories/OrganizationWriter";
import { Cnpj } from "../domain/valueObjects/Cnpj";
import { Slug } from "../domain/valueObjects/Slug";
import { type DbReader, type DbWriter, requireWriter } from "./database";

/**
 * Projeção para a listagem do console da plataforma: os campos de domínio e os
 * de controle que a tela mostra. Não é a entidade; é leitura de tela.
 */
export type OrganizationSummary = OrganizationDocument &
  Pick<Doc<"organizations">, "_id" | "_creationTime" | "criado_em">;

/**
 * O que uma ONG já criada pode mudar por fora da entidade (seeds e testes).
 * `slug` fica de fora de propósito: é imutável depois de divulgado.
 */
export type OrganizationPatch = {
  nome?: string;
  cidade?: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  situacao?: Doc<"organizations">["situacao"];
};

/** Projeção dos campos de controle da ficha, para a tela de configurações. */
export type OrganizationProfileSummary = {
  _id: Id<"organization_settings">;
  atualizado_em?: number;
};

/**
 * «repository» Do agregado Organization: único ponto que lê e grava as
 * tabelas `organizations` (a raiz) e `organization_settings` (a ficha).
 *
 * Recebe o `db` pronto de quem chama e nunca obtém um por conta própria
 * (regra 1 do PRD #147): numa função escopada (`orgQuery`/`orgMutation`) ele
 * já vem com o isolamento por ONG; no console da plataforma, é o `db` do
 * administrador. É o último elo da cadeia de escrita: quando chega aqui, a
 * entidade e as regras já foram conferidas.
 *
 * Numa ONG já gravada, `update` grava só a tabela que mudou (`changes()`): a
 * ONG não pode alterar a própria linha em `organizations` (regra de isolamento
 * em `lib/rowLevelSecurity.ts`), e a ficha não ganha data de atualização
 * quando a plataforma só suspende a ONG.
 */
export class OrganizationRepository implements OrganizationWriter, OrganizationLookup {
  private readonly db: DbReader | DbWriter;

  constructor(db: DbReader | DbWriter) {
    this.db = db;
  }

  async findById(id: Id<"organizations">): Promise<Organization | null> {
    const document = await this.db.get("organizations", id);
    if (!document) {
      return null;
    }
    const profile = await this.findProfileDocument(id);
    return Organization.fromDocument(document, profile ?? undefined);
  }

  /** Projeção: os campos de controle da ficha, ou `null` se a ONG ainda não salvou a dela. */
  async findProfileSummary(
    organizationId: Id<"organizations">,
  ): Promise<OrganizationProfileSummary | null> {
    const document = await this.findProfileDocument(organizationId);
    return document ? { _id: document._id, atualizado_em: document.atualizado_em } : null;
  }

  /** Projeção: o documento cru, para quem precisa dos campos de controle (portal, sessão, seeds). */
  async findDocumentBySlug(slug: string): Promise<Doc<"organizations"> | null> {
    return await this.db
      .query("organizations")
      .withIndex("by_slug", (q) => q.eq("slug", Slug.normalize(slug)))
      .unique();
  }

  /** Projeção: o documento cru da ONG com este CNPJ. */
  async findDocumentByCnpj(cnpj: string): Promise<Doc<"organizations"> | null> {
    const normalized = Cnpj.normalize(cnpj);
    if (!normalized) {
      return null;
    }
    return await this.db
      .query("organizations")
      .withIndex("by_cnpj", (q) => q.eq("cnpj", normalized))
      .unique();
  }

  /** Todas as ONGs, da mais nova para a mais antiga. */
  async listSummaries(): Promise<OrganizationSummary[]> {
    const documents = await this.db.query("organizations").collect();
    return documents
      .sort((a, b) => b.criado_em - a.criado_em)
      .map((document) => ({
        ...Organization.fromDocument(document).toDocument(),
        _id: document._id,
        _creationTime: document._creationTime,
        criado_em: document.criado_em,
      }));
  }

  async findIdBySlug(slug: Slug): Promise<Id<"organizations"> | null> {
    return (await this.findDocumentBySlug(slug.value))?._id ?? null;
  }

  async findIdByCnpj(cnpj: Cnpj): Promise<Id<"organizations"> | null> {
    return (await this.findDocumentByCnpj(cnpj.value))?._id ?? null;
  }

  async save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">> {
    const writer = requireWriter(this.db, "OrganizationRepository");
    const id = await writer.insert("organizations", {
      ...organization.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
    if (organization.profile) {
      await this.saveProfile(id, organization.profile, actorId);
    }
    return id;
  }

  async update(organization: Organization, actorId?: Id<"users">): Promise<void> {
    const id = organization.id;
    if (!id) {
      throw new Error("OrganizationRepository.update recebeu uma ONG que nunca foi gravada.");
    }
    const writer = requireWriter(this.db, "OrganizationRepository");
    const changes = organization.changes();
    if (changes.organization) {
      await writer.patch(id, {
        ...organization.toDocument(),
        atualizado_em: Date.now(),
        atualizado_por: actorId,
      });
    }
    if (changes.profile && organization.profile) {
      await this.saveProfile(id, organization.profile, actorId);
    }
  }

  /**
   * Grava só a situação. Suspender e reativar não mexem em slug nem CNPJ, então
   * não passam pelas regras de unicidade nem regravam a linha inteira: uma ONG
   * antiga com CNPJ repetido continua podendo ser suspensa e reativada.
   */
  async updateStatus(organization: Organization, actorId?: Id<"users">): Promise<void> {
    const id = organization.id;
    if (!id) {
      throw new Error(
        "OrganizationRepository.updateStatus recebeu uma ONG que nunca foi gravada.",
      );
    }
    await requireWriter(this.db, "OrganizationRepository").patch(id, {
      situacao: organization.situacao,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  /** Atalho para seeds e testes que mudam um campo sem passar pela entidade. */
  async patchFields(
    id: Id<"organizations">,
    patch: OrganizationPatch,
    actorId?: Id<"users">,
  ): Promise<void> {
    await requireWriter(this.db, "OrganizationRepository").patch(id, {
      ...patch,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  private async findProfileDocument(
    organizationId: Id<"organizations">,
  ): Promise<Doc<"organization_settings"> | null> {
    return await this.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .unique();
  }

  /** Uma ficha por ONG: cria na primeira vez, atualiza nas seguintes. */
  private async saveProfile(
    organizationId: Id<"organizations">,
    profile: OrganizationProfile,
    actorId?: Id<"users">,
  ): Promise<void> {
    const writer = requireWriter(this.db, "OrganizationRepository");
    const payload = {
      organization_id: organizationId,
      ...profile.toDocument(),
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    };
    const existing = await this.findProfileDocument(organizationId);
    if (existing) {
      await writer.patch(existing._id, payload);
      return;
    }
    await writer.insert("organization_settings", payload);
  }
}
