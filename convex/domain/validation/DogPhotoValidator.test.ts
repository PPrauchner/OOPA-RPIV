import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { MAX_GALLERY_PHOTOS } from "../../lib/storage";
import { DogPhoto } from "../entities/DogPhoto";
import type { DogPhotoLookup } from "../repositories/DogPhotoLookup";
import type { DogPhotoWriter } from "../repositories/DogPhotoWriter";
import { DogPhotoValidator } from "./DogPhotoValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const PHOTO_ID = "dog_photos_1" as Id<"dog_photos">;

const photo = () =>
  DogPhoto.create({ dog_id: DOG_ID, storage_id: "storage_1" as Id<"_storage"> });

function lookup(count: number): DogPhotoLookup & { countByDog: ReturnType<typeof vi.fn> } {
  return { countByDog: vi.fn(() => Promise.resolve(count)) };
}

function nextLink(): DogPhotoWriter & { save: ReturnType<typeof vi.fn> } {
  return { save: vi.fn(() => Promise.resolve(PHOTO_ID)) };
}

describe("DogPhotoValidator", () => {
  it("galeria cheia interrompe a cadeia e não chama a etapa final", async () => {
    const next = nextLink();
    const photos = lookup(MAX_GALLERY_PHOTOS);

    await expect(
      new DogPhotoValidator(photos, next).save(ORGANIZATION_ID, photo(), ACTOR_ID),
    ).rejects.toThrow(/limite/i);

    expect(photos.countByDog).toHaveBeenCalledWith(DOG_ID);
    expect(next.save).not.toHaveBeenCalled();
  });

  it("a última vaga da galeria ainda passa e chama a etapa final uma vez", async () => {
    const next = nextLink();

    const result = await new DogPhotoValidator(lookup(MAX_GALLERY_PHOTOS - 1), next).save(
      ORGANIZATION_ID,
      photo(),
      ACTOR_ID,
    );

    expect(next.save).toHaveBeenCalledTimes(1);
    expect(result).toBe(PHOTO_ID);
  });
});
