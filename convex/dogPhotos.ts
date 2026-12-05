import { v } from "convex/values";

import { recordAudit } from "./audit";
import { DogPhoto } from "./domain/entities/DogPhoto";
import type { DogPhotoService } from "./domain/services/DogPhotoService";
import { DogPhotoValidator } from "./domain/validation/DogPhotoValidator";
import { forbidden, notFound } from "./errors";
import { requirePermission } from "./lib/auth";
import { MAX_GALLERY_PHOTOS, validateImageStorage } from "./lib/storage";
import { hasPermission } from "./permissions";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { filePath, registerPrivateFile } from "./lib/privateFiles";
import { DogPhotoRepository } from "./repositories/DogPhotoRepository";
import { DogRepository } from "./repositories/DogRepository";

const galleryPhotoValidator = v.object({
  _id: v.id("dog_photos"),
  dog_id: v.id("dogs"),
  storage_id: v.id("_storage"),
  url: v.union(v.string(), v.null()),
  descricao: v.optional(v.string()),
  criado_em: v.number(),
});

export const listByDog = orgQuery({
  args: { dogId: v.id("dogs") },
  returns: v.object({
    photos: v.array(galleryPhotoValidator),
    count: v.number(),
    maxPhotos: v.number(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "dogs.read")) {
      throw forbidden();
    }

    const dog = await DogRepository.fromContext(ctx, organizationId).findById(args.dogId);
    if (!dog) {
      throw notFound("Cao");
    }

    const photos = await DogPhotoRepository.fromContext(ctx, organizationId).listByDog(
      args.dogId,
    );

    const enriched = photos.map((photo) => ({
      _id: photo._id,
      dog_id: photo.dog_id,
      storage_id: photo.storage_id,
      url: filePath("dog_photo", photo._id),
      descricao: photo.descricao,
      criado_em: photo.criado_em,
    }));

    return {
      photos: enriched,
      count: enriched.length,
      maxPhotos: MAX_GALLERY_PHOTOS,
    };
  },
});

export const add = orgMutation({
  args: {
    dogId: v.id("dogs"),
    storageId: v.id("_storage"),
    descricao: v.optional(v.string()),
  },
  returns: v.id("dog_photos"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "dogs.edit");

    const current = await DogRepository.fromContext(ctx, organizationId).findById(
      args.dogId,
    );
    if (!current) {
      throw notFound("Cao");
    }

    await validateImageStorage(ctx, args.storageId);
    await registerPrivateFile(ctx, organizationId, args.storageId, "dog_photo_asset");

    const photo = DogPhoto.create({
      dog_id: args.dogId,
      storage_id: args.storageId,
      descricao: args.descricao,
    });
    const repository = DogPhotoRepository.fromContext(ctx, organizationId);
    const service: DogPhotoService = new DogPhotoValidator(repository, repository);
    const photoId = await service.save(organizationId, photo, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "dog_photos.add",
      entityType: "dog",
      entityId: args.dogId,
      summary: `Foto adicionada ao cao ${current.dog.nome}`,
    });

    return photoId;
  },
});
