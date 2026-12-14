import { forbidden } from "../../errors";
import { MAX_GALLERY_PHOTOS } from "../../lib/storage";
import type { DogPhoto } from "../entities/DogPhoto";
import type { DogPhotoLookup } from "../repositories/DogPhotoLookup";
import { DataValidator } from "./DataValidator";

export type DogPhotoRulesInput = { photo: DogPhoto };

/** Limite de fotos adicionais por animal. */
export class DogPhotoLimitDataValidator extends DataValidator<DogPhotoRulesInput> {
  private readonly photos: DogPhotoLookup;

  constructor(photos: DogPhotoLookup) {
    super();
    this.photos = photos;
  }

  protected async handle({ photo }: DogPhotoRulesInput): Promise<void> {
    const count = await this.photos.countByDog(photo.dogId);
    if (count >= MAX_GALLERY_PHOTOS) {
      throw forbidden(`Limite de ${MAX_GALLERY_PHOTOS} fotos adicionais atingido.`);
    }
  }
}

/** Fábrica da cadeia de regras de contexto da galeria. */
export function dogPhotoDataValidator(
  photos: DogPhotoLookup,
): DataValidator<DogPhotoRulesInput> {
  return new DogPhotoLimitDataValidator(photos);
}
