import { v } from "convex/values";

import { recordAudit } from "./audit";
import { serviceCategoryValidator } from "./domainValidators";
import { conflict, forbidden, notFound, validationError } from "./errors";
import { requirePermission } from "./lib/auth";
import { hasPermission } from "./permissions";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { ServiceItem } from "./domain/entities/ServiceItem";
import { ServiceItemRepository } from "./domain/repositories/ServiceItemRepository";

const serviceValidator = v.object({
  _id: v.id("services"),
  nome: v.string(),
  descricao: v.optional(v.string()),
  categoria: serviceCategoryValidator,
  valor_padrao: v.number(),
  ativo: v.boolean(),
  criado_em: v.number(),
  atualizado_em: v.optional(v.number()),
});

function normalizeNome(nome: string): string {
  return nome.trim().replace(/\s+/g, " ");
}

function assertValidValor(valor: number): void {
  if (!Number.isFinite(valor) || valor < 0) {
    throw validationError("Valor padrão deve ser um número maior ou igual a zero.");
  }
}

export const list = orgQuery({
  args: {
    search: v.optional(v.string()),
    ativo: v.optional(v.boolean()),
  },
  returns: v.array(serviceValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "services.manage")) {
      throw forbidden();
    }

    const repository = new ServiceItemRepository(ctx, organizationId);
    const services = await repository.list(args.search, args.ativo);

    return services
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((service) => ({
        _id: service._id,
        nome: service.nome,
        descricao: service.descricao,
        categoria: service.categoria,
        valor_padrao: service.valor_padrao,
        ativo: service.ativo,
        criado_em: service.criado_em,
        atualizado_em: service.atualizado_em,
      }));
  },
});

/** Catálogo ativo consumido pelo lançamento de atendimentos. */
export const listActiveForAppointments = orgQuery({
  args: {},
  returns: v.array(serviceValidator),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.create");

    const repository = new ServiceItemRepository(ctx, organizationId);
    const services = (await repository.list(undefined, true)).slice(0, 500);
    return services
      .filter((service) => service.ativo)
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((service) => ({
        _id: service._id,
        nome: service.nome,
        descricao: service.descricao,
        categoria: service.categoria,
        valor_padrao: service.valor_padrao,
        ativo: service.ativo,
        criado_em: service.criado_em,
        atualizado_em: service.atualizado_em,
      }));
  },
});

export const create = orgMutation({
  args: {
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: serviceCategoryValidator,
    valor_padrao: v.number(),
  },
  returns: v.id("services"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "services.manage");

    const nome = normalizeNome(args.nome);
    if (!nome) {
      throw validationError("Nome do serviço obrigatório.");
    }
    assertValidValor(args.valor_padrao);

    const repository = new ServiceItemRepository(ctx, organizationId);
    const existing = await repository.findByName(nome);
    if (existing) {
      throw conflict("Já existe um serviço com este nome.");
    }

    const serviceId = await repository.save(new ServiceItem({
      nome,
      descricao: args.descricao,
      categoria: args.categoria,
      valorPadrao: args.valor_padrao,
    }), actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "services.create",
      entityType: "service",
      entityId: serviceId,
      summary: `Serviço criado: ${nome}`,
    });

    return serviceId;
  },
});

export const update = orgMutation({
  args: {
    serviceId: v.id("services"),
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: serviceCategoryValidator,
    valor_padrao: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "services.manage");

    const repository = new ServiceItemRepository(ctx, organizationId);
    const service = await repository.findDocumentById(args.serviceId);
    if (!service) {
      throw notFound("Serviço");
    }

    const nome = normalizeNome(args.nome);
    if (!nome) {
      throw validationError("Nome do serviço obrigatório.");
    }
    assertValidValor(args.valor_padrao);

    const duplicate = await repository.findByName(nome, args.serviceId);
    if (duplicate) {
      throw conflict("Já existe um serviço com este nome.");
    }

    await repository.update(new ServiceItem({ id: args.serviceId, nome, descricao: args.descricao, categoria: args.categoria, valorPadrao: args.valor_padrao, ativo: service.ativo }), actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "services.update",
      entityType: "service",
      entityId: args.serviceId,
      summary: `Serviço atualizado: ${nome}`,
    });

    return null;
  },
});

export const setActive = orgMutation({
  args: {
    serviceId: v.id("services"),
    ativo: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "services.manage");

    const repository = new ServiceItemRepository(ctx, organizationId);
    const service = await repository.findDocumentById(args.serviceId);
    if (!service) {
      throw notFound("Serviço");
    }

    if (service.ativo === args.ativo) {
      return null;
    }

    await repository.setActive(args.serviceId, args.ativo, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: args.ativo ? "services.activate" : "services.deactivate",
      entityType: "service",
      entityId: args.serviceId,
      summary: `${args.ativo ? "Serviço ativado" : "Serviço desativado"}: ${service.nome}`,
    });

    return null;
  },
});
