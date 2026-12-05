import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import { recordAudit } from "./audit";
import {
  dogSexValidator,
  dogSizeValidator,
  dogSpeciesValidator,
  dogStatusValidator,
  } from "./domainValidators";
import { forbidden, notFound } from "./errors";
import { Microchip } from "./domain/valueObjects";
import { Dog } from "./domain/entities/Dog";
import type { DogService } from "./domain/services/DogService";
import { DogValidator } from "./domain/validation/DogValidator";
import {
  dogHasRecentGraveOccurrence,
  filterDogForViewer,
} from "./lib/dogs";
import { requirePermission } from "./lib/auth";
import { normalizePaginationOpts } from "./lib/pagination";
import { validateImageStorage } from "./lib/storage";
import { privateFilePath, registerPrivateFile } from "./lib/privateFiles";
import { hasPermission } from "./permissions";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { DogRepository } from "./repositories/DogRepository";

const dogSummaryValidator = v.object({
  _id: v.id("dogs"),
  microchip: v.optional(v.string()),
  nome: v.string(),
  especie: dogSpeciesValidator,
  porte: dogSizeValidator,
  status_atual: dogStatusValidator,
  foto_perfil_url: v.union(v.string(), v.null()),
  grave_alert: v.boolean(),
});

const dogDetailValidator = v.object({
  _id: v.id("dogs"),
  microchip: v.optional(v.string()),
  nome: v.string(),
  especie: dogSpeciesValidator,
  sexo: dogSexValidator,
  data_nascimento_aproximada: v.optional(v.number()),
  porte: dogSizeValidator,
  raca_aparente: v.optional(v.string()),
  cor_pelagem: v.optional(v.string()),
  caracteristicas_visuais: v.optional(v.string()),
  caracteristicas_comportamentais: v.optional(v.string()),
  condicoes_saude: v.optional(v.string()),
  castrado: v.boolean(),
  vacinas_em_dia: v.boolean(),
  foto_perfil_storage_id: v.optional(v.id("_storage")),
  foto_perfil_url: v.union(v.string(), v.null()),
  status_atual: dogStatusValidator,
  pessoa_atual_id: v.optional(v.id("people")),
  observacoes: v.optional(v.string()),
  criado_em: v.number(),
  criado_por: v.optional(v.id("users")),
  atualizado_em: v.optional(v.number()),
  atualizado_por: v.optional(v.id("users")),
  grave_alert: v.boolean(),
});

const dogInputFields = {
  microchip: v.optional(v.string()),
  nome: v.string(),
  especie: dogSpeciesValidator,
  sexo: dogSexValidator,
  data_nascimento_aproximada: v.optional(v.number()),
  porte: dogSizeValidator,
  raca_aparente: v.optional(v.string()),
  cor_pelagem: v.optional(v.string()),
  caracteristicas_visuais: v.optional(v.string()),
  caracteristicas_comportamentais: v.optional(v.string()),
  condicoes_saude: v.optional(v.string()),
  castrado: v.boolean(),
  vacinas_em_dia: v.boolean(),
  foto_perfil_storage_id: v.id("_storage"),
  observacoes: v.optional(v.string()),
};

export const create = orgMutation({
  args: dogInputFields,
  returns: v.id("dogs"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "dogs.create");

    const dog = Dog.create(args, { requireProfilePhoto: true });

    await validateImageStorage(ctx, args.foto_perfil_storage_id);
    await registerPrivateFile(ctx, organizationId, args.foto_perfil_storage_id, "dog_profile");

    const repository = DogRepository.fromContext(ctx, organizationId);
    const service: DogService = new DogValidator(repository, repository);
    const dogId = await service.save(organizationId, dog, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "dogs.create",
      entityType: "dog",
      entityId: dogId,
      summary: `${args.especie === "gato" ? "Gato" : "Cão"} cadastrado: ${dog.nome} (${dog.microchip?.value ?? "sem microchip"})`,
    });

    return dogId;
  },
});

export const update = orgMutation({
  args: {
    dogId: v.id("dogs"),
    nome: v.string(),
    especie: dogSpeciesValidator,
    sexo: dogSexValidator,
    data_nascimento_aproximada: v.optional(v.number()),
    porte: dogSizeValidator,
    raca_aparente: v.optional(v.string()),
    cor_pelagem: v.optional(v.string()),
    caracteristicas_visuais: v.optional(v.string()),
    caracteristicas_comportamentais: v.optional(v.string()),
    condicoes_saude: v.optional(v.string()),
    castrado: v.boolean(),
    vacinas_em_dia: v.boolean(),
    foto_perfil_storage_id: v.optional(v.id("_storage")),
    observacoes: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "dogs.edit");

    const repository = DogRepository.fromContext(ctx, organizationId);
    const current = await repository.findById(args.dogId);
    if (!current) {
      throw notFound("Animal");
    }

    const updatedDog = current.dog;
    updatedDog.updateProfile(args);

    if (args.foto_perfil_storage_id) {
      await validateImageStorage(ctx, args.foto_perfil_storage_id);
      await registerPrivateFile(ctx, organizationId, args.foto_perfil_storage_id, "dog_profile");
    }

    const service: DogService = new DogValidator(repository, repository);
    await service.update(args.dogId, updatedDog, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "dogs.update",
      entityType: "dog",
      entityId: args.dogId,
      summary: `Animal atualizado: ${updatedDog.nome}`,
    });

    return null;
  },
});

export const changeStatus = orgMutation({
  args: {
    dogId: v.id("dogs"),
    status: dogStatusValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "dogs.change_status");

    const repository = DogRepository.fromContext(ctx, organizationId);
    const current = await repository.findById(args.dogId);
    if (!current) {
      throw notFound("Animal");
    }

    const dog = current.dog;
    const transition = dog.changeStatus(args.status);
    if (!transition.changed) {
      return null;
    }

    const service: DogService = new DogValidator(repository, repository);
    await service.updateStatus(args.dogId, dog, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "dogs.change_status",
      entityType: "dog",
      entityId: args.dogId,
      summary: `Status alterado para ${args.status}: ${dog.nome}`,
      metadata: { from: transition.previousStatus, to: transition.currentStatus },
    });

    return null;
  },
});

export const get = orgQuery({
  args: {
    dogId: v.id("dogs"),
    now: v.number(),
  },
  returns: v.union(dogDetailValidator, v.null()),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "dogs.read")) {
      throw forbidden();
    }

    const record = await DogRepository.fromContext(ctx, organizationId).findById(
      args.dogId,
    );
    if (!record) {
      return null;
    }

    const dog = record.document;
    const filtered = filterDogForViewer(dog, actor.permissions);
    const grave_alert = await dogHasRecentGraveOccurrence(
      ctx,
      organizationId,
      dog._id,
      args.now,
    );

    return {
      ...filtered,
      foto_perfil_url: dog.foto_perfil_storage_id
        ? await privateFilePath(ctx, dog.organization_id, dog.foto_perfil_storage_id, "dog_profile")
        : null,
      grave_alert,
    };
  },
});

export const list = orgQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(dogStatusValidator),
    porte: v.optional(dogSizeValidator),
    search: v.optional(v.string()),
    graveRecent: v.optional(v.boolean()),
    now: v.number(),
  },
  returns: v.object({
    page: v.array(dogSummaryValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "dogs.read")) {
      throw forbidden();
    }

    const search = args.search?.trim().toLowerCase();
    const result = await DogRepository.fromContext(ctx, organizationId).list(
      normalizePaginationOpts(args.paginationOpts),
      args.status,
    );

    const page = (
      await Promise.all(
        result.page.map(async (dog) => {
          if (args.porte && dog.porte !== args.porte) {
            return null;
          }

          if (search) {
            const haystack = `${dog.nome} ${dog.microchip ?? ""}`.toLowerCase();
            if (!haystack.includes(search)) {
              return null;
            }
          }

          const grave_alert = await dogHasRecentGraveOccurrence(
            ctx,
            organizationId,
            dog._id,
            args.now,
          );
          if (args.graveRecent && !grave_alert) {
            return null;
          }

          return {
            _id: dog._id,
            microchip: dog.microchip,
            nome: dog.nome,
            especie: dog.especie ?? ("cao" as const),
            porte: dog.porte,
            status_atual: dog.status_atual,
            foto_perfil_url: dog.foto_perfil_storage_id
              ? await privateFilePath(ctx, dog.organization_id, dog.foto_perfil_storage_id, "dog_profile")
              : null,
            grave_alert,
          };
        }),
      )
    ).filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const microchipExists = orgQuery({
  args: {
    microchip: v.string(),
  },
  returns: v.object({
    exists: v.boolean(),
    nome: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (
      !hasPermission(actor.permissions, "dogs.create") &&
      !hasPermission(actor.permissions, "dogs.read")
    ) {
      throw forbidden();
    }

    const microchip = Microchip.normalize(args.microchip);
    if (microchip.length !== 15) {
      return { exists: false, nome: null };
    }

    const record = await DogRepository.fromContext(ctx, organizationId).findByMicrochip(
      microchip,
    );

    return { exists: record !== null, nome: record?.document.nome ?? null };
  },
});

export const findByMicrochip = orgQuery({
  args: {
    microchip: v.string(),
    now: v.number(),
  },
  returns: v.union(dogDetailValidator, v.null()),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "dogs.read")) {
      throw forbidden();
    }

    const microchip = Microchip.normalize(args.microchip);
    if (!microchip) {
      return null;
    }

    const record = await DogRepository.fromContext(ctx, organizationId).findByMicrochip(
      microchip,
    );
    if (!record) {
      return null;
    }

    const dog = record.document;
    const filtered = filterDogForViewer(dog, actor.permissions);
    const grave_alert = await dogHasRecentGraveOccurrence(
      ctx,
      organizationId,
      dog._id,
      args.now,
    );

    return {
      ...filtered,
      foto_perfil_url: dog.foto_perfil_storage_id
        ? await privateFilePath(ctx, dog.organization_id, dog.foto_perfil_storage_id, "dog_profile")
        : null,
      grave_alert,
    };
  },
});
