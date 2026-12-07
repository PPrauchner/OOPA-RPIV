import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { OccurrenceType } from "../domain/entities/OccurrenceType";
import type { OccurrenceTypeLookup } from "../domain/repositories/OccurrenceTypeLookup";
import type { OccurrenceTypeWriter } from "../domain/repositories/OccurrenceTypeWriter";

/**
 * «repository» Único ponto de acesso ao banco para o catálogo de tipos de
 * ocorrência. Recebe o `db` do controller (ADR 0001).
 */
export class OccurrenceTypeRepository implements OccurrenceTypeWriter, OccurrenceTypeLookup {
  private readonly db: DatabaseReader | DatabaseWriter;
  private readonly organizationId: Id<"organizations">;

  constructor(
    db: DatabaseReader | DatabaseWriter,
    organizationId: Id<"organizations">,
  ) {
    this.db = db;
    this.organizationId = organizationId;
  }

  public static fromContext(
    context: Pick<QueryCtx | MutationCtx, "db">,
    organizationId: Id<"organizations">,
  ): OccurrenceTypeRepository {
    return new OccurrenceTypeRepository(context.db, organizationId);
  }

  async findById(id: Id<"occurrence_types">): Promise<OccurrenceType | null> {
    const document = await this.findDocumentById(id);
    return document ? OccurrenceType.fromDocument(document) : null;
  }

  async findDocumentById(id: Id<"occurrence_types">): Promise<Doc<"occurrence_types"> | null> {
    const document = await this.db.get("occurrence_types", id);
    return document?.organization_id === this.organizationId ? document : null;
  }

  async findDocumentByName(nome: string): Promise<Doc<"occurrence_types"> | null> {
    return await this.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (query) =>
        query.eq("organization_id", this.organizationId).eq("nome", nome),
      )
      .unique();
  }

  /** Todos os tipos da ONG, ativos ou não. */
  async listDocuments(): Promise<Doc<"occurrence_types">[]> {
    return await this.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (query) =>
        query.eq("organization_id", this.organizationId),
      )
      .collect();
  }

  async hasOtherWithName(nome: string, exceptId?: Id<"occurrence_types">): Promise<boolean> {
    const wanted = nome.toLowerCase();
    return (await this.listDocuments()).some(
      (type) => type._id !== exceptId && type.nome.toLowerCase() === wanted,
    );
  }

  async save(
    organizationId: Id<"organizations">,
    type: OccurrenceType,
    actorId: Id<"users">,
  ): Promise<Id<"occurrence_types">> {
    return await this.writer().insert("occurrence_types", {
      organization_id: organizationId,
      ...type.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  async update(type: OccurrenceType, actorId: Id<"users">): Promise<void> {
    await this.writer().patch("occurrence_types", this.storedId(type), {
      ...type.toDocument(),
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  async updateStatus(type: OccurrenceType, actorId: Id<"users">): Promise<void> {
    await this.writer().patch("occurrence_types", this.storedId(type), {
      ativo: type.ativo,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  private storedId(type: OccurrenceType): Id<"occurrence_types"> {
    if (!type.id) {
      throw new Error("OccurrenceTypeRepository recebeu um tipo que nunca foi gravado.");
    }
    return type.id;
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("OccurrenceTypeRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
