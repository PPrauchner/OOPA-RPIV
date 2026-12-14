import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import type { DogPhoto } from "../domain/entities/DogPhoto";
import type { DogPhotoLookup } from "../domain/repositories/DogPhotoLookup";
import type { DogPhotoWriter } from "../domain/repositories/DogPhotoWriter";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/**
 * «repository» Único ponto de acesso ao banco para a galeria de fotos.
 * Recebe o `db` já escopado pela ONG, como os demais repositories.
 *
 * A foto só nasce e nunca é carregada para alteração, então não há `findById`
 * de entidade: a galeria é lida como projeção (`listByDog`), com os campos de
 * controle que a tela mostra.
 */
export class DogPhotoRepository implements DogPhotoWriter, DogPhotoLookup {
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
  ): DogPhotoRepository {
    return new DogPhotoRepository(context.db, organizationId);
  }

  /** Projeção: fotos do animal, da mais recente para a mais antiga. */
  async listByDog(dogId: Id<"dogs">): Promise<Doc<"dog_photos">[]> {
    return await this.db
      .query("dog_photos")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .order("desc")
      .collect();
  }

  async countByDog(dogId: Id<"dogs">): Promise<number> {
    return (await this.listByDog(dogId)).length;
  }

  async save(
    organizationId: Id<"organizations">,
    photo: DogPhoto,
    actorId: Id<"users">,
  ): Promise<Id<"dog_photos">> {
    return await this.writer().insert("dog_photos", {
      organization_id: organizationId,
      ...photo.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error(
        "DogPhotoRepository aberto só para leitura: quem chamou é uma query.",
      );
    }
    return this.db;
  }
}
