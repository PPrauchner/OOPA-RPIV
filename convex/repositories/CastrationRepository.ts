import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { CastrationRequest } from "../domain/entities/CastrationRequest";
import type {
  CastrationLookup,
  CastrationService,
} from "../domain/services/CastrationService";

export type CastrationRecord = {
  id: Id<"castration_requests">;
  document: Doc<"castration_requests">;
  request: CastrationRequest;
};

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

function toRecord(document: Doc<"castration_requests">): CastrationRecord {
  return {
    id: document._id,
    document,
    request: CastrationRequest.fromDocument(document),
  };
}

/**
 * «repository» Único ponto de acesso ao banco para solicitações de castração.
 * Recebe o `db` já escopado pela ONG, como os demais repositories.
 */
export class CastrationRepository implements CastrationService, CastrationLookup {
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

  async findById(id: Id<"castration_requests">): Promise<CastrationRecord | null> {
    const document = await this.db.get("castration_requests", id);
    return document ? toRecord(document) : null;
  }

  /** A fila anda por ordem de solicitação: a mais antiga primeiro (FIFO). */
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

  async findPersonName(id: Id<"people">): Promise<string | undefined> {
    return (await this.db.get("people", id))?.nome_completo;
  }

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

  async update(id: Id<"castration_requests">, request: CastrationRequest): Promise<void> {
    await this.writer().patch("castration_requests", id, request.toDocument());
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
