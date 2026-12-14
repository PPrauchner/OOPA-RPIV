import type { Id } from "../../_generated/dataModel";
import type { DogPhoto } from "../entities/DogPhoto";
import type { DogPhotoLookup } from "../repositories/DogPhotoLookup";
import type { DogPhotoWriter } from "../repositories/DogPhotoWriter";
import type { DataValidator } from "./DataValidator";
import { dogPhotoDataValidator, type DogPhotoRulesInput } from "./dogPhotoDataValidator";

/**
 * «validator» Elo da cadeia de escrita da galeria do animal.
 * Confere o limite de fotos e, se passar, entrega ao próximo elo.
 */
export class DogPhotoValidator implements DogPhotoWriter {
  private readonly rules: DataValidator<DogPhotoRulesInput>;
  private readonly next: DogPhotoWriter;

  constructor(photos: DogPhotoLookup, next: DogPhotoWriter) {
    this.rules = dogPhotoDataValidator(photos);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    photo: DogPhoto,
    actorId: Id<"users">,
  ): Promise<Id<"dog_photos">> {
    await this.rules.validate({ photo });
    return await this.next.save(organizationId, photo, actorId);
  }
}
