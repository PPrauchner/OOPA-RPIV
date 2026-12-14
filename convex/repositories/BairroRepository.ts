import type { Doc, Id } from "../_generated/dataModel";
import { Bairro } from "../domain/entities/Bairro";
import type { BairroLookup } from "../domain/repositories/BairroLookup";
import type { BairroNameLookup, BairroService } from "../domain/services/BairroService";
import { type DbReader, type DbWriter, requireWriter } from "./database";

export type BairroRecord = {
  id: Id<"bairros">;
  document: Doc<"bairros">;
  bairro: Bairro;
};

type DatabaseContext = { db: DbReader | DbWriter };

function toRecord(document: Doc<"bairros">): BairroRecord {
  return {
    id: document._id,
    document,
    bairro: Bairro.fromDocument(document),
  };
}

/**
 * «repository» Leitura e escrita de bairros.
 */
export class BairroRepository implements BairroLookup, BairroNameLookup, BairroService {
  private readonly db: DbReader | DbWriter;

  constructor(db: DbReader | DbWriter) {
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
    return await requireWriter(this.db, "BairroRepository").insert("bairros", {
      organization_id: organizationId,
      ...bairro.toDocument(),
      criado_em: Date.now(),
    });
  }

  async update(id: Id<"bairros">, bairro: Bairro): Promise<void> {
    await requireWriter(this.db, "BairroRepository").patch(id, {
      ativo: bairro.ativo,
      atualizado_em: Date.now(),
    });
  }
}
