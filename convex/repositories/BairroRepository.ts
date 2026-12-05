import type { Doc, Id } from "../_generated/dataModel";
import type { BairroLookup } from "../domain/services/BairroLookup";
import type { DbReader } from "./database";

/**
 * «repository» Leitura de bairros. Por enquanto só o que a ficha da ONG usa;
 * a fatia de Pessoas + bairros completa este repository.
 */
export class BairroRepository implements BairroLookup {
  private readonly db: DbReader;

  constructor(db: DbReader) {
    this.db = db;
  }

  async findById(id: Id<"bairros">): Promise<Doc<"bairros"> | null> {
    return await this.db.get("bairros", id);
  }

  async isActive(id: Id<"bairros">): Promise<boolean> {
    return Boolean((await this.findById(id))?.ativo);
  }
}
