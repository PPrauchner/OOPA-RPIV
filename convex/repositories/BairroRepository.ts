import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { Bairro } from "../domain/entities/Bairro";
import type { BairroLookup } from "../domain/services/BairroLookup";
import type { BairroNameLookup, BairroService } from "../domain/services/BairroService";

export type BairroRecord = {
  id: Id<"bairros">;
  document: Doc<"bairros">;
  bairro: Bairro;
};

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

function toRecord(document: Doc<"bairros">): BairroRecord {
  return {
    id: document._id,
    document,
    bairro: Bairro.fromDocument(document),
  };
}

/**
 * «repository» Leitura de bairros. Por enquanto só o que a ficha da ONG usa;
 * a fatia de Pessoas + bairros completa este repository.
 */
export class BairroRepository implements BairroLookup, BairroNameLookup, BairroService {
  private readonly db: DatabaseReader | DatabaseWriter;

  constructor(db: DatabaseReader | DatabaseWriter) {
    this.db = db;
  }

  public static fromContext(context: DatabaseContext): BairroRepository {
    return new BairroRepository(context.db);
  }

  async findById(id: Id<"bairros">): Promise<Doc<"bairros"> | null> {
    return await this.db.get("bairros", id);
  }

  async isActive(id: Id<"bairros">): Promise<boolean> {
    return Boolean((await this.findById(id))?.ativo);
  }

  async findRecordById(id: Id<"bairros">): Promise<BairroRecord | null> {
    const document = await this.findById(id);
    return document ? toRecord(document) : null;
  }

  async findIdByName(
    organizationId: Id<"organizations">,
    nome: string,
  ): Promise<Id<"bairros"> | null> {
    const document = await this.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (query) =>
        query.eq("organization_id", organizationId).eq("nome", nome),
      )
      .unique();
    return document?._id ?? null;
  }

  async list(organizationId: Id<"organizations">): Promise<Doc<"bairros">[]> {
    return await this.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (query) =>
        query.eq("organization_id", organizationId),
      )
      .collect();
  }

  async save(
    organizationId: Id<"organizations">,
    bairro: Bairro,
  ): Promise<Id<"bairros">> {
    return await this.writer().insert("bairros", {
      organization_id: organizationId,
      ...bairro.toDocument(),
      criado_em: Date.now(),
    });
  }

  async update(id: Id<"bairros">, bairro: Bairro): Promise<void> {
    await this.writer().patch(id, {
      ativo: bairro.ativo,
      atualizado_em: Date.now(),
    });
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error(
        "BairroRepository aberto só para leitura: quem chamou é uma query.",
      );
    }
    return this.db;
  }
}
