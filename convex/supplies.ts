import { v } from "convex/values";

import { recordAudit } from "./audit";
import { supplyCategoryValidator } from "./domainValidators";
import { conflict, forbidden, notFound, validationError } from "./errors";
import { requirePermission } from "./lib/auth";
import { hasPermission } from "./permissions";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { Supply } from "./domain/entities/Supply";
import { SupplyRepository } from "./domain/repositories/SupplyRepository";

const supplyValidator = v.object({
  _id: v.id("supplies"),
  nome: v.string(),
  descricao: v.optional(v.string()),
  categoria: supplyCategoryValidator,
  unidade_medida: v.optional(v.string()),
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
  returns: v.array(supplyValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "supplies.manage")) {
      throw forbidden();
    }

    const repository = new SupplyRepository(ctx, organizationId);
    const supplies = await repository.list(args.search, args.ativo);

    return supplies
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((supply) => ({
        _id: supply._id,
        nome: supply.nome,
        descricao: supply.descricao,
        categoria: supply.categoria,
        unidade_medida: supply.unidade_medida,
        valor_padrao: supply.valor_padrao,
        ativo: supply.ativo,
        criado_em: supply.criado_em,
        atualizado_em: supply.atualizado_em,
      }));
  },
});

/** Catálogo ativo consumido pelo lançamento de atendimentos. */
export const listActiveForAppointments = orgQuery({
  args: {},
  returns: v.array(supplyValidator),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.create");

    const repository = new SupplyRepository(ctx, organizationId);
    const supplies = (await repository.list(undefined, true)).slice(0, 500);
    return supplies
      .filter((supply) => supply.ativo)
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((supply) => ({
        _id: supply._id,
        nome: supply.nome,
        descricao: supply.descricao,
        categoria: supply.categoria,
        unidade_medida: supply.unidade_medida,
        valor_padrao: supply.valor_padrao,
        ativo: supply.ativo,
        criado_em: supply.criado_em,
        atualizado_em: supply.atualizado_em,
      }));
  },
});

export const create = orgMutation({
  args: {
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: supplyCategoryValidator,
    unidade_medida: v.optional(v.string()),
    valor_padrao: v.number(),
  },
  returns: v.id("supplies"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "supplies.manage");

    const nome = normalizeNome(args.nome);
    if (!nome) {
      throw validationError("Nome do insumo obrigatório.");
    }
    assertValidValor(args.valor_padrao);

    const repository = new SupplyRepository(ctx, organizationId);
    const existing = await repository.findByName(nome);
    if (existing) {
      throw conflict("Já existe um insumo com este nome.");
    }

    const supplyId = await repository.save(new Supply({
      nome,
      descricao: args.descricao,
      categoria: args.categoria,
      unidadeMedida: args.unidade_medida,
      valorPadrao: args.valor_padrao,
    }), actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "supplies.create",
      entityType: "supply",
      entityId: supplyId,
      summary: `Insumo criado: ${nome}`,
    });

    return supplyId;
  },
});

export const update = orgMutation({
  args: {
    supplyId: v.id("supplies"),
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: supplyCategoryValidator,
    unidade_medida: v.optional(v.string()),
    valor_padrao: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "supplies.manage");

    const repository = new SupplyRepository(ctx, organizationId);
    const supply = await repository.findDocumentById(args.supplyId);
    if (!supply) {
      throw notFound("Insumo");
    }

    const nome = normalizeNome(args.nome);
    if (!nome) {
      throw validationError("Nome do insumo obrigatório.");
    }
    assertValidValor(args.valor_padrao);

    const duplicate = await repository.findByName(nome, args.supplyId);
    if (duplicate) {
      throw conflict("Já existe um insumo com este nome.");
    }

    await repository.update(new Supply({ id: args.supplyId, nome, descricao: args.descricao, categoria: args.categoria, unidadeMedida: args.unidade_medida, valorPadrao: args.valor_padrao, ativo: supply.ativo }), actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "supplies.update",
      entityType: "supply",
      entityId: args.supplyId,
      summary: `Insumo atualizado: ${nome}`,
    });

    return null;
  },
});

export const setActive = orgMutation({
  args: {
    supplyId: v.id("supplies"),
    ativo: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "supplies.manage");

    const repository = new SupplyRepository(ctx, organizationId);
    const supply = await repository.findDocumentById(args.supplyId);
    if (!supply) {
      throw notFound("Insumo");
    }

    if (supply.ativo === args.ativo) {
      return null;
    }

    await repository.setActive(args.supplyId, args.ativo, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: args.ativo ? "supplies.activate" : "supplies.deactivate",
      entityType: "supply",
      entityId: args.supplyId,
      summary: `${args.ativo ? "Insumo ativado" : "Insumo desativado"}: ${supply.nome}`,
    });

    return null;
  },
});
