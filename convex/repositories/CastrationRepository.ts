import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { CastrationRequest } from "../domain/entities/CastrationRequest";
import type { CastrationLookup } from "../domain/repositories/CastrationLookup";
import type { CastrationWriter } from "../domain/repositories/CastrationWriter";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/**
 * «repository» Único ponto de acesso ao banco para solicitações de castração.
 * Recebe o `db` já escopado pela ONG, como os demais repositories.
 *
 * `findById` devolve a entidade, para quem vai alterá-la. As telas usam as
 * projeções `findDocumentById`, `list` e `find*Name`, que devolvem o documento
 * cru ou o dado de outra tabela que a tela mostra junto.
 */
export class CastrationRepository implements CastrationWriter, CastrationLookup {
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
    context: DatabaseContext,
    organizationId: Id<"organizations">,
  ): CastrationRepository {
    return new CastrationRepository(context.db, organizationId);
  }

  async findById(id: Id<"castration_requests">): Promise<CastrationRequest | null> {
    const document = await this.findDocumentById(id);
    return document ? CastrationRequest.fromDocument(document) : null;
  }

  /** Projeção: o documento cru da solicitação, para a tela. */
  async findDocumentById(
    id: Id<"castration_requests">,
  ): Promise<Doc<"castration_requests"> | null> {
    return await this.db.get("castration_requests", id);
  }

  /** Projeção: a fila anda por ordem de solicitação, a mais antiga primeiro (FIFO). */
  async list(
    paginationOpts: PaginationOptions,
  ): Promise<PaginationResult<Doc<"castration_requests">>> {
    return await this.db
      .query("castration_requests")
      .withIndex("by_organization_and_data_solicitacao", (query) =>
        query.eq("organization_id", this.organizationId),
      )
      .order("asc")
      .paginate(paginationOpts);
  }

  /** Projeção: o nome da pessoa que a tela mostra ao lado da solicitação. */
  async findPersonName(id: Id<"people">): Promise<string | undefined> {
    return (await this.db.get("people", id))?.nome_completo;
  }

  /** Projeção: o nome do animal que a tela mostra ao lado da solicitação. */
  async findDogName(id: Id<"dogs">): Promise<string | undefined> {
    return (await this.db.get("dogs", id))?.nome;
  }

  async personExists(id: Id<"people">): Promise<boolean> {
    return (await this.db.get("people", id)) !== null;
  }

  async dogExists(id: Id<"dogs">): Promise<boolean> {
    return (await this.db.get("dogs", id)) !== null;
  }

  async save(
    organizationId: Id<"organizations">,
    request: CastrationRequest,
    actorId: Id<"users">,
  ): Promise<Id<"castration_requests">> {
    return await this.writer().insert("castration_requests", {
      organization_id: organizationId,
      ...request.toDocument(),
      criado_por: actorId,
      criado_em: Date.now(),
    });
  }

  async update(request: CastrationRequest): Promise<void> {
    if (!request.id) {
      throw new Error("CastrationRepository recebeu uma solicitação que nunca foi gravada.");
    }
    await this.writer().patch("castration_requests", request.id, request.toDocument());
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error(
        "CastrationRepository aberto só para leitura: quem chamou é uma query.",
      );
    }
    return this.db;
  }
}
