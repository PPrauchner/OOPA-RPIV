import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { RescueRequest } from "../domain/entities/RescueRequest";
import type { RescueLookup } from "../domain/repositories/RescueLookup";
import type { RescueWriter } from "../domain/repositories/RescueWriter";

/**
 * «repository» Único ponto de acesso ao banco para as solicitações de resgate.
 * Recebe o `db` do controller (ADR 0001).
 */
export class RescueRepository implements RescueWriter, RescueLookup {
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
  ): RescueRepository {
    return new RescueRepository(context.db, organizationId);
  }

  async findById(id: Id<"rescue_requests">): Promise<RescueRequest | null> {
    const document = await this.findDocumentById(id);
    return document ? RescueRequest.fromDocument(document) : null;
  }

  async findDocumentById(id: Id<"rescue_requests">): Promise<Doc<"rescue_requests"> | null> {
    const document = await this.db.get("rescue_requests", id);
    return document?.organization_id === this.organizationId ? document : null;
  }

  /** Solicitações da ONG, com filtro opcional de situação. A ordem é de quem chama. */
  async list(status?: Doc<"rescue_requests">["status"]): Promise<Doc<"rescue_requests">[]> {
    return await this.db
      .query("rescue_requests")
      .withIndex("by_organization_and_status", (query) => {
        const scoped = query.eq("organization_id", this.organizationId);
        return status ? scoped.eq("status", status) : scoped;
      })
      .collect();
  }

  async findDogName(id: Id<"dogs">): Promise<string | undefined> {
    return (await this.db.get("dogs", id))?.nome;
  }

  async findPersonName(id: Id<"people">): Promise<string | undefined> {
    return (await this.db.get("people", id))?.nome_completo;
  }

  async dogExists(id: Id<"dogs">): Promise<boolean> {
    const dog = await this.db.get("dogs", id);
    return dog !== null && dog.organization_id === this.organizationId;
  }

  async personExists(id: Id<"people">): Promise<boolean> {
    const person = await this.db.get("people", id);
    return person !== null && person.organization_id === this.organizationId;
  }

  async save(
    organizationId: Id<"organizations">,
    rescue: RescueRequest,
    actorId: Id<"users">,
  ): Promise<Id<"rescue_requests">> {
    return await this.writer().insert("rescue_requests", {
      organization_id: organizationId,
      ...rescue.toDocument(),
      criado_por: actorId,
      criado_em: Date.now(),
    });
  }

  async update(rescue: RescueRequest): Promise<void> {
    if (!rescue.id) {
      throw new Error("RescueRepository recebeu uma solicitação que nunca foi gravada.");
    }
    await this.writer().patch("rescue_requests", rescue.id, {
      status: rescue.status,
      descricao_ong: rescue.descricaoOng,
      atualizado_em: Date.now(),
    });
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("RescueRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
