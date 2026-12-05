import type { Id } from "../../_generated/dataModel";
import type { DogPhoto } from "../entities/DogPhoto";

/**
 * «service» Contrato comum da cadeia de escrita da galeria do animal.
 * `DogPhotoValidator` e `DogPhotoRepository` implementam esta interface.
 */
export interface DogPhotoService {
  save(
    organizationId: Id<"organizations">,
    photo: DogPhoto,
    actorId: Id<"users">,
  ): Promise<Id<"dog_photos">>;
}

/** Consulta usada pela regra do limite de fotos, sempre limitada à ONG ativa. */
export interface DogPhotoLookup {
  countByDog(dogId: Id<"dogs">): Promise<number>;
}
