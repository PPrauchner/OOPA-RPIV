import type { Doc, Id } from "../_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import { Organization, type OrganizationDocument } from "../domain/entities/Organization";
import type { OrganizationLookup } from "../domain/repositories/OrganizationLookup";
import type { OrganizationWriter } from "../domain/repositories/OrganizationWriter";
import { Cnpj } from "../domain/valueObjects/Cnpj";
import { Slug } from "../domain/valueObjects/Slug";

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

/**
 * «repository» Único ponto que lê e grava a tabela `organizations`.
 *
 * Recebe o `db` pronto de quem chama e nunca obtém um por conta própria
 * (regra 1 do PRD #147): numa função escopada (`orgQuery`/`orgMutation`) ele
 * já vem com o isolamento por ONG; no console da plataforma, é o `db` do
 * administrador. É o último elo da cadeia de escrita: quando chega aqui, a
 * entidade e as regras já foram conferidas.
 */
export class OrganizationRepository implements OrganizationWriter, OrganizationLookup {
  private readonly db: DatabaseReader | DatabaseWriter;

  constructor(db: DatabaseReader | DatabaseWriter) {
    this.db = db;
  }

  async findById(id: Id<"organizations">): Promise<Organization | null> {
    const document = await this.db.get("organizations", id);
    return document ? Organization.fromDocument(document) : null;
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
    return await this.writer().insert("organizations", {
      ...organization.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  async update(organization: Organization, actorId?: Id<"users">): Promise<void> {
    if (!organization.id) {
      throw new Error("OrganizationRepository.update recebeu uma ONG que nunca foi gravada.");
    }
    await this.writer().patch(organization.id, {
      ...organization.toDocument(),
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
    await this.writer().patch(id, {
      ...patch,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("OrganizationRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
