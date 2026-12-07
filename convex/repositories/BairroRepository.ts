import type { Doc, Id } from "../_generated/dataModel";
import type { DatabaseReader, QueryCtx } from "../_generated/server";
import type { BairroLookup } from "../domain/repositories/BairroLookup";

/**
 * «repository» Leitura de bairros. Por enquanto só o que a ficha da ONG usa;
 * a fatia de Pessoas + bairros completa este repository.
 */
export class BairroRepository implements BairroLookup {
  private readonly db: DatabaseReader;

  constructor(db: DatabaseReader) {
    this.db = db;
  }

  public static fromContext(context: Pick<QueryCtx, "db">): BairroRepository {
    return new BairroRepository(context.db);
  }

  async findById(id: Id<"bairros">): Promise<Doc<"bairros"> | null> {
    return await this.db.get("bairros", id);
  }

  async isActive(id: Id<"bairros">): Promise<boolean> {
    return Boolean((await this.findById(id))?.ativo);
  }
}
