import { v } from "convex/values";

import { recordAudit } from "./audit";
import { OccurrenceType } from "./domain/entities/OccurrenceType";
import type { OccurrenceTypeWriter } from "./domain/repositories/OccurrenceTypeWriter";
import { OccurrenceTypeValidator } from "./domain/validation/OccurrenceTypeValidator";
import { occurrenceCategoryValidator, severityValidator } from "./domainValidators";
import { forbidden, notFound } from "./errors";
import { requirePermission } from "./lib/auth";
import {
  canCreateOccurrenceCategory,
  categoryPermissionLabel,
} from "./lib/occurrences";
import { hasPermission } from "./permissions";
import { RECTIFICATION_TYPE_NAME } from "./lib/occurrenceTypeNames";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { OccurrenceTypeRepository } from "./repositories/OccurrenceTypeRepository";

const occurrenceTypeSummaryValidator = v.object({
  _id: v.id("occurrence_types"),
  nome: v.string(),
  categoria: occurrenceCategoryValidator,
  requer_foto: v.boolean(),
  gravidade_padrao: severityValidator,
  ativo: v.boolean(),
  criado_em: v.number(),
  atualizado_em: v.optional(v.number()),
  required_permission: v.string(),
});

const occurrenceTypeOptionValidator = v.object({
  _id: v.id("occurrence_types"),
  nome: v.string(),
  categoria: occurrenceCategoryValidator,
  requer_foto: v.boolean(),
  gravidade_padrao: severityValidator,
});

export const list = orgQuery({
  args: {
    search: v.optional(v.string()),
    ativo: v.optional(v.boolean()),
  },
  returns: v.array(occurrenceTypeSummaryValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "occurrence_types.manage")) {
      throw forbidden();
    }

    const search = args.search?.trim().toLowerCase();
    const types = await OccurrenceTypeRepository.fromContext(ctx, organizationId).listDocuments();

    return types
      .filter((type) => {
        if (args.ativo !== undefined && type.ativo !== args.ativo) {
          return false;
        }
        if (search && !type.nome.toLowerCase().includes(search)) {
          return false;
        }
        return true;
      })
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((type) => ({
        _id: type._id,
        nome: type.nome,
        categoria: type.categoria,
        requer_foto: type.requer_foto,
        gravidade_padrao: type.gravidade_padrao,
        ativo: type.ativo,
        criado_em: type.criado_em,
        atualizado_em: type.atualizado_em,
        required_permission: categoryPermissionLabel(type.categoria),
      }));
  },
});

export const availableForCreate = orgQuery({
  args: {},
  returns: v.array(occurrenceTypeOptionValidator),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    const types = await OccurrenceTypeRepository.fromContext(ctx, organizationId).listDocuments();

    return types
      .filter(
        (type) =>
          type.ativo &&
          type.nome !== RECTIFICATION_TYPE_NAME &&
          canCreateOccurrenceCategory(actor.permissions, type.categoria),
      )
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((type) => ({
        _id: type._id,
        nome: type.nome,
        categoria: type.categoria,
        requer_foto: type.requer_foto,
        gravidade_padrao: type.gravidade_padrao,
      }));
  },
});

export const create = orgMutation({
  args: {
    nome: v.string(),
    categoria: occurrenceCategoryValidator,
    requer_foto: v.boolean(),
    gravidade_padrao: severityValidator,
  },
  returns: v.id("occurrence_types"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "occurrence_types.manage");

    const type = OccurrenceType.create({
      nome: args.nome,
      categoria: args.categoria,
      requer_foto: args.requer_foto,
      gravidade_padrao: args.gravidade_padrao,
    });

    const repository = OccurrenceTypeRepository.fromContext(ctx, organizationId);
    const writer: OccurrenceTypeWriter = new OccurrenceTypeValidator(repository, repository);
    const typeId = await writer.save(organizationId, type, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "occurrence_types.create",
      entityType: "occurrence_type",
      entityId: typeId,
      summary: `Tipo de ocorrência criado: ${type.nome}`,
    });

    return typeId;
  },
});

export const update = orgMutation({
  args: {
    occurrenceTypeId: v.id("occurrence_types"),
    nome: v.string(),
    categoria: occurrenceCategoryValidator,
    requer_foto: v.boolean(),
    gravidade_padrao: severityValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "occurrence_types.manage");

    const repository = OccurrenceTypeRepository.fromContext(ctx, organizationId);
    const type = await repository.findById(args.occurrenceTypeId);
    if (!type) {
      throw notFound("Tipo de ocorrência");
    }

    type.rename(args.nome);
    type.configure({
      categoria: args.categoria,
      requer_foto: args.requer_foto,
      gravidade_padrao: args.gravidade_padrao,
    });

    const writer: OccurrenceTypeWriter = new OccurrenceTypeValidator(repository, repository);
    await writer.update(type, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "occurrence_types.update",
      entityType: "occurrence_type",
      entityId: args.occurrenceTypeId,
      summary: `Tipo de ocorrência atualizado: ${type.nome}`,
    });

    return null;
  },
});

export const setActive = orgMutation({
  args: {
    occurrenceTypeId: v.id("occurrence_types"),
    ativo: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "occurrence_types.manage");

    const repository = OccurrenceTypeRepository.fromContext(ctx, organizationId);
    const type = await repository.findById(args.occurrenceTypeId);
    if (!type) {
      throw notFound("Tipo de ocorrência");
    }

    if (!type.setActive(args.ativo)) {
      return null;
    }

    const writer: OccurrenceTypeWriter = new OccurrenceTypeValidator(repository, repository);
    await writer.updateStatus(type, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: args.ativo ? "occurrence_types.activate" : "occurrence_types.deactivate",
      entityType: "occurrence_type",
      entityId: args.occurrenceTypeId,
      summary: `${args.ativo ? "Tipo ativado" : "Tipo desativado"}: ${type.nome}`,
    });

    return null;
  },
});
