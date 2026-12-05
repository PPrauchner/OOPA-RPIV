import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { recordAudit } from "./audit";
import { CastrationRequest } from "./domain/entities/CastrationRequest";
import type { CastrationService } from "./domain/services/CastrationService";
import type { DogService } from "./domain/services/DogService";
import { CastrationValidator } from "./domain/validation/CastrationValidator";
import { DogValidator } from "./domain/validation/DogValidator";
import {
  castrationAnimalDescricaoValidator,
  castrationStatusValidator,
} from "./domainValidators";
import { forbidden, notFound } from "./errors";
import { requirePermission } from "./lib/auth";
import { normalizePaginationOpts } from "./lib/pagination";
import { hasPermission } from "./permissions";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { CastrationRepository } from "./repositories/CastrationRepository";
import { DogRepository } from "./repositories/DogRepository";

const castrationSummaryValidator = v.object({
  _id: v.id("castration_requests"),
  pessoa_id: v.id("people"),
  pessoa_nome: v.optional(v.string()),
  dog_id: v.optional(v.id("dogs")),
  dog_nome: v.optional(v.string()),
  animal_descricao: castrationAnimalDescricaoValidator,
  data_solicitacao: v.number(),
  data_agendada: v.optional(v.number()),
  status: castrationStatusValidator,
  observacoes: v.optional(v.string()),
});

async function enrichCastration(
  repository: CastrationRepository,
  request: Doc<"castration_requests">,
) {
  const [pessoaNome, dogNome] = await Promise.all([
    repository.findPersonName(request.pessoa_id),
    request.dog_id ? repository.findDogName(request.dog_id) : undefined,
  ]);

  return {
    _id: request._id,
    pessoa_id: request.pessoa_id,
    pessoa_nome: pessoaNome,
    dog_id: request.dog_id,
    dog_nome: dogNome,
    animal_descricao: request.animal_descricao,
    data_solicitacao: request.data_solicitacao,
    data_agendada: request.data_agendada,
    status: request.status,
    observacoes: request.observacoes,
  };
}

export const create = orgMutation({
  args: {
    pessoa_id: v.id("people"),
    animal_descricao: castrationAnimalDescricaoValidator,
    dog_id: v.optional(v.id("dogs")),
    observacoes: v.optional(v.string()),
  },
  returns: v.id("castration_requests"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "castration.create");

    const request = CastrationRequest.create(args, Date.now());
    const repository = CastrationRepository.fromContext(ctx, organizationId);
    const service: CastrationService = new CastrationValidator(repository, repository);
    const castrationId = await service.save(organizationId, request, actor._id);

    const pessoaNome = await repository.findPersonName(args.pessoa_id);
    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "castration.create",
      entityType: "castration_request",
      entityId: castrationId,
      summary: `Solicitação de castração registrada para ${pessoaNome ?? ""}`,
    });

    return castrationId;
  },
});

export const updateDataSolicitacao = orgMutation({
  args: {
    castrationId: v.id("castration_requests"),
    data_solicitacao: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "castration.manage");

    const repository = CastrationRepository.fromContext(ctx, organizationId);
    const current = await repository.findById(args.castrationId);
    if (!current) {
      throw notFound("Solicitação de castração");
    }

    const request = current.request;
    const previousDate = request.dataSolicitacao;
    request.reorder(args.data_solicitacao);
    const service: CastrationService = new CastrationValidator(repository, repository);
    await service.update(args.castrationId, request);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "castration.update_data_solicitacao",
      entityType: "castration_request",
      entityId: args.castrationId,
      summary: "Posição na fila de castração reordenada",
      metadata: {
        data_anterior: previousDate,
        data_nova: args.data_solicitacao,
      },
    });

    return null;
  },
});

export const updateStatus = orgMutation({
  args: {
    castrationId: v.id("castration_requests"),
    status: castrationStatusValidator,
    data_agendada: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "castration.manage");

    const repository = CastrationRepository.fromContext(ctx, organizationId);
    const current = await repository.findById(args.castrationId);
    if (!current) {
      throw notFound("Solicitação de castração");
    }

    const request = current.request;
    const previousStatus = request.status;
    request.changeStatus(args.status, args.data_agendada);
    const service: CastrationService = new CastrationValidator(repository, repository);
    await service.update(args.castrationId, request);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "castration.update_status",
      entityType: "castration_request",
      entityId: args.castrationId,
      summary: `Status da castração alterado para ${args.status}`,
      metadata: { status_anterior: previousStatus, status_novo: args.status },
    });

    return null;
  },
});

export const markRealizada = orgMutation({
  args: {
    castrationId: v.id("castration_requests"),
    dogId: v.optional(v.id("dogs")),
  },
  returns: v.id("dogs"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "castration.manage");

    const repository = CastrationRepository.fromContext(ctx, organizationId);
    const current = await repository.findById(args.castrationId);
    if (!current) {
      throw notFound("Solicitação de castração");
    }

    const request = current.request;
    request.assertCanMarkDone();

    let dogId = args.dogId ?? request.dogId;
    let dogCriado = false;

    if (!dogId) {
      // Sem animal vinculado, a castração cadastra um pela mesma cadeia do cão
      // (DogValidator → DogRepository), sem repetir a regra do animal.
      const dogRepository = DogRepository.fromContext(ctx, organizationId);
      const dogService: DogService = new DogValidator(dogRepository, dogRepository);
      const newDog = request.toNewDog();
      dogId = await dogService.save(organizationId, newDog, actor._id);
      dogCriado = true;

      await recordAudit(ctx, {
        organizationId,
        actorUserId: actor._id,
        action: "dogs.create",
        entityType: "dog",
        entityId: dogId,
        summary: `Animal cadastrado a partir de solicitação de castração: ${newDog.nome}`,
      });
    }

    request.markDone(dogId);
    const service: CastrationService = new CastrationValidator(repository, repository);
    await service.update(args.castrationId, request);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "castration.mark_realizada",
      entityType: "castration_request",
      entityId: args.castrationId,
      summary: "Castração marcada como realizada",
      metadata: { dog_id: dogId, dog_criado: dogCriado },
    });

    return dogId;
  },
});

export const list = orgQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(castrationStatusValidator),
  },
  returns: v.object({
    page: v.array(castrationSummaryValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "castration.read")) {
      throw forbidden();
    }

    const repository = CastrationRepository.fromContext(ctx, organizationId);
    const status = args.status;

    const result = await repository.list(normalizePaginationOpts(args.paginationOpts));

    const filtered = status
      ? result.page.filter((request) => request.status === status)
      : result.page;

    const page = await Promise.all(
      filtered.map((request) => enrichCastration(repository, request)),
    );

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const get = orgQuery({
  args: {
    castrationId: v.id("castration_requests"),
  },
  returns: v.union(castrationSummaryValidator, v.null()),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "castration.read")) {
      throw forbidden();
    }

    const repository = CastrationRepository.fromContext(ctx, organizationId);
    const current = await repository.findById(args.castrationId);
    if (!current) {
      return null;
    }

    return await enrichCastration(repository, current.document);
  },
});
