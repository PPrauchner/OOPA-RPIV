import type { Doc, Id } from "../_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import { Organization } from "../domain/entities/Organization";
import type { OrganizationLookup, OrganizationService } from "../domain/services/OrganizationService";
import { Cnpj } from "../domain/valueObjects/Cnpj";
import { Slug } from "../domain/valueObjects/Slug";
import { PersistenceException } from "../errors";

/** Uma ONG lida do banco: a entidade, mais o documento para quem precisa dos campos de controle. */
export type OrganizationRecord = {
  id: Id<"organizations">;
  document: Doc<"organizations">;
  organization: Organization;
};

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

function toRecord(document: Doc<"organizations">): OrganizationRecord {
  return { id: document._id, document, organization: Organization.fromDocument(document) };
}

/**
 * «repository» Único ponto que lê e grava a tabela `organizations`.
 *
 * Recebe o `db` pronto de quem chama e nunca obtém um por conta própria
 * (regra 1 do PRD #147): numa função escopada (`orgQuery`/`orgMutation`) ele
 * já vem com o isolamento por ONG; no console da plataforma, é o `db` do
 * administrador. É o último elo da cadeia de escrita: quando chega aqui, a
 * entidade e as regras já foram conferidas.
 */
export class OrganizationRepository implements OrganizationService, OrganizationLookup {
  private readonly db: DatabaseReader | DatabaseWriter;

  constructor(db: DatabaseReader | DatabaseWriter) {
    this.db = db;
  }

  async findById(id: Id<"organizations">): Promise<OrganizationRecord | null> {
    const document = await this.db.get("organizations", id);
    return document ? toRecord(document) : null;
  }

  async findBySlug(slug: string): Promise<OrganizationRecord | null> {
    const document = await this.db
      .query("organizations")
      .withIndex("by_slug", (q) => q.eq("slug", Slug.normalize(slug)))
      .unique();
    return document ? toRecord(document) : null;
  }

  async findByCnpj(cnpj: string): Promise<OrganizationRecord | null> {
    const normalized = Cnpj.normalize(cnpj);
    if (!normalized) {
      return null;
    }
    const document = await this.db
      .query("organizations")
      .withIndex("by_cnpj", (q) => q.eq("cnpj", normalized))
      .unique();
    return document ? toRecord(document) : null;
  }

  /** Todas as ONGs, da mais nova para a mais antiga. */
  async list(): Promise<OrganizationRecord[]> {
    const documents = await this.db.query("organizations").collect();
    return documents.sort((a, b) => b.criado_em - a.criado_em).map(toRecord);
  }

  async findIdBySlug(slug: Slug): Promise<Id<"organizations"> | null> {
    return (await this.findBySlug(slug.value))?.id ?? null;
  }

  async findIdByCnpj(cnpj: Cnpj): Promise<Id<"organizations"> | null> {
    return (await this.findByCnpj(cnpj.value))?.id ?? null;
  }

  async save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">> {
    const writer = this.writer();
    try {
      return await writer.insert("organizations", {
        ...organization.toDocument(),
        criado_em: Date.now(),
        criado_por: actorId,
      });
    } catch {
      throw new PersistenceException("Não foi possível cadastrar a organização. Tente novamente.");
    }
  }

  async update(
    id: Id<"organizations">,
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<void> {
    const writer = this.writer();
    try {
      await writer.patch(id, {
        ...organization.toDocument(),
        atualizado_em: Date.now(),
        atualizado_por: actorId,
      });
    } catch {
      throw new PersistenceException("Não foi possível atualizar a organização. Tente novamente.");
    }
  }

  /** Atalho para seeds e testes que mudam um campo sem passar pela entidade. */
  async patchFields(
    id: Id<"organizations">,
    patch: OrganizationPatch,
    actorId?: Id<"users">,
  ): Promise<void> {
    const writer = this.writer();
    try {
      await writer.patch(id, {
        ...patch,
        atualizado_em: Date.now(),
        atualizado_por: actorId,
      });
    } catch {
      throw new PersistenceException("Não foi possível atualizar a organização. Tente novamente.");
    }
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("OrganizationRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
