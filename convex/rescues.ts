import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { recordAudit } from "./audit";
import { RescueRequest } from "./domain/entities/RescueRequest";
import type { RescueWriter } from "./domain/repositories/RescueWriter";
import { RescueValidator } from "./domain/validation/RescueValidator";
import { rescueStatusValidator, severityValidator } from "./domainValidators";
import { forbidden, notFound } from "./errors";
import { requirePermission } from "./lib/auth";
import { fanOutNotification } from "./lib/notifications";
import { validateImageStorage } from "./lib/storage";
import { hasPermission } from "./permissions";
import { privateFilePath, registerPrivateFile } from "./lib/privateFiles";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { BairroRepository } from "./repositories/BairroRepository";
import { RescueRepository } from "./repositories/RescueRepository";

const SEVERITY_RANK: Record<string, number> = {
  alta: 3,
  media: 2,
  baixa: 1,
  info: 0,
};

const rescueSummaryValidator = v.object({
  _id: v.id("rescue_requests"),
  tipo: v.string(),
  gravidade: severityValidator,
  descricao_solicitante: v.string(),
  status: rescueStatusValidator,
  bairro_id: v.optional(v.id("bairros")),
  bairro_nome: v.union(v.string(), v.null()),
  dog_id: v.optional(v.id("dogs")),
  dog_nome: v.optional(v.string()),
  solicitante_id: v.optional(v.id("people")),
  solicitante_nome: v.optional(v.string()),
  criado_em: v.number(),
});

const rescueDetailValidator = rescueSummaryValidator.extend({
  local_descricao: v.optional(v.string()),
  descricao_ong: v.optional(v.string()),
  fotos_urls: v.array(v.string()),
  criado_por: v.id("users"),
  atualizado_em: v.optional(v.number()),
});

async function enrichRescue(
  rescues: RescueRepository,
  bairros: BairroRepository,
  rescue: Doc<"rescue_requests">,
) {
  const [bairro, dogNome, solicitanteNome] = await Promise.all([
    rescue.bairro_id ? bairros.findById(rescue.bairro_id) : null,
    rescue.dog_id ? rescues.findDogName(rescue.dog_id) : undefined,
    rescue.solicitante_id ? rescues.findPersonName(rescue.solicitante_id) : undefined,
  ]);

  return {
    _id: rescue._id,
    tipo: rescue.tipo,
    gravidade: rescue.gravidade,
    descricao_solicitante: rescue.descricao_solicitante,
    status: rescue.status,
    bairro_id: rescue.bairro_id,
    bairro_nome: bairro?.nome ?? null,
    dog_id: rescue.dog_id,
    dog_nome: dogNome,
    solicitante_id: rescue.solicitante_id,
    solicitante_nome: solicitanteNome,
    criado_em: rescue.criado_em,
  };
}

export const create = orgMutation({
  args: {
    solicitante_id: v.optional(v.id("people")),
    tipo: v.string(),
    gravidade: severityValidator,
    descricao_solicitante: v.string(),
    bairro_id: v.optional(v.id("bairros")),
    local_descricao: v.optional(v.string()),
    dog_id: v.optional(v.id("dogs")),
    photo_storage_ids: v.array(v.id("_storage")),
  },
  returns: v.id("rescue_requests"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "rescues.create");

    const rescue = RescueRequest.create({
      solicitante_id: args.solicitante_id,
      tipo: args.tipo,
      gravidade: args.gravidade,
      descricao_solicitante: args.descricao_solicitante,
      bairro_id: args.bairro_id,
      local_descricao: args.local_descricao,
      dog_id: args.dog_id,
      fotos: args.photo_storage_ids,
    });

    const repository = RescueRepository.fromContext(ctx, organizationId);
    const writer: RescueWriter = new RescueValidator(
      repository,
      BairroRepository.fromContext(ctx),
      repository,
    );
    const rescueId = await writer.save(organizationId, rescue, actor._id);

    // Roda na mesma transação da gravação: foto recusada desfaz a solicitação.
    for (const storageId of args.photo_storage_ids) {
      await validateImageStorage(ctx, storageId);
      await registerPrivateFile(ctx, organizationId, storageId, "rescue_photo");
    }

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "rescues.create",
      entityType: "rescue_request",
      entityId: rescueId,
      summary: `Solicitação de resgate registrada: ${rescue.tipo}`,
      metadata: { gravidade: args.gravidade },
    });

    if (args.gravidade === "alta") {
      await fanOutNotification(ctx, {
        organizationId,
        // A preferencia lida e a do vinculo com **esta** ONG (issue #25):
        // quem desligou o alerta aqui continua recebendo na outra, e
        // vice-versa. `!== false` mantem o padrao opt-out — vinculo que
        // nunca mexeu na preferencia recebe.
        shouldNotify: (user) =>
          hasPermission(user.permissions, "rescues.manage") &&
          user.membership.receber_alertas_resgate !== false,
        tipo: "rescue_alert",
        titulo: "Alerta de resgate urgente",
        mensagem: `${actor.nome} registrou um resgate de gravidade alta: ${rescue.tipo}.`,
        entidade_tipo: "rescue_request",
        entidade_id: rescueId,
      });
    }

    return rescueId;
  },
});

export const updateStatus = orgMutation({
  args: {
    rescueId: v.id("rescue_requests"),
    status: rescueStatusValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "rescues.manage");

    const repository = RescueRepository.fromContext(ctx, organizationId);
    const rescue = await repository.findById(args.rescueId);
    if (!rescue) {
      throw notFound("Solicitação de resgate");
    }

    const { changed, previousStatus } = rescue.changeStatus(args.status);
    if (!changed) {
      return null;
    }

    const writer: RescueWriter = new RescueValidator(
      repository,
      BairroRepository.fromContext(ctx),
      repository,
    );
    await writer.update(rescue);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "rescues.update_status",
      entityType: "rescue_request",
      entityId: args.rescueId,
      summary: `Status do resgate alterado para ${args.status}`,
      metadata: { status_anterior: previousStatus, status_novo: args.status },
    });

    return null;
  },
});

export const setOngDescription = orgMutation({
  args: {
    rescueId: v.id("rescue_requests"),
    descricao_ong: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "rescues.manage");

    const repository = RescueRepository.fromContext(ctx, organizationId);
    const rescue = await repository.findById(args.rescueId);
    if (!rescue) {
      throw notFound("Solicitação de resgate");
    }

    rescue.describeByOng(args.descricao_ong);

    const writer: RescueWriter = new RescueValidator(
      repository,
      BairroRepository.fromContext(ctx),
      repository,
    );
    await writer.update(rescue);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "rescues.set_ong_description",
      entityType: "rescue_request",
      entityId: args.rescueId,
      summary: "Descrição da ONG registrada para o resgate",
    });

    return null;
  },
});

export const list = orgQuery({
  args: {
    status: v.optional(rescueStatusValidator),
  },
  returns: v.array(rescueSummaryValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "rescues.read")) {
      throw forbidden();
    }

    const repository = RescueRepository.fromContext(ctx, organizationId);
    const rescues = await repository.list(args.status);

    const sorted = [...rescues].sort((left, right) => {
      const gravityDiff =
        SEVERITY_RANK[right.gravidade] - SEVERITY_RANK[left.gravidade];
      if (gravityDiff !== 0) {
        return gravityDiff;
      }
      const dateDiff = right.criado_em - left.criado_em;
      if (dateDiff !== 0) {
        return dateDiff;
      }
      // Desempate estável: dois registros criados no mesmo milissegundo
      // continuam saindo do mais recente para o mais antigo.
      return right._creationTime - left._creationTime;
    });

    const bairros = BairroRepository.fromContext(ctx);
    return await Promise.all(
      sorted.map((rescue) => enrichRescue(repository, bairros, rescue)),
    );
  },
});

export const get = orgQuery({
  args: {
    rescueId: v.id("rescue_requests"),
  },
  returns: v.union(rescueDetailValidator, v.null()),
  handler: async (ctx, args) => {
    const actor = ctx.user;
    if (!hasPermission(actor.permissions, "rescues.read")) {
      throw forbidden();
    }

    const repository = RescueRepository.fromContext(ctx, ctx.organizationId);
    const rescue = await repository.findDocumentById(args.rescueId);
    if (!rescue) {
      return null;
    }

    const summary = await enrichRescue(repository, BairroRepository.fromContext(ctx), rescue);
    const fotosUrls = (await Promise.all(
      rescue.fotos.map((storageId) => privateFilePath(ctx, rescue.organization_id, storageId, "rescue_photo")),
    )).filter((url): url is string => url !== null);

    return {
      ...summary,
      local_descricao: rescue.local_descricao,
      descricao_ong: rescue.descricao_ong,
      fotos_urls: fotosUrls,
      criado_por: rescue.criado_por,
      atualizado_em: rescue.atualizado_em,
    };
  },
});
