import type { Id } from "../../_generated/dataModel";
import type { DogPhoto } from "../entities/DogPhoto";

/**
 * Contrato comum da cadeia de escrita da foto da galeria do animal.
 * `DogPhotoValidator` e `DogPhotoRepository` implementam esta interface.
 * A foto não admite alteração: só nasce, por isso não há `update`.
 */
export interface DogPhotoWriter {
  save(
    organizationId: Id<"organizations">,
    photo: DogPhoto,
    actorId: Id<"users">,
  ): Promise<Id<"dog_photos">>;
}
