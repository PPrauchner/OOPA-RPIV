import { v } from "convex/values";

// O portal público resolve a ONG pelo slug e não exige autenticação.
// eslint-disable-next-line no-restricted-imports -- exceção do portal público
import { query } from "./_generated/server";
import { recordAudit } from "./audit";
import { Bairro } from "./domain/entities/Bairro";
import { forbidden, notFound } from "./errors";
import { requireAnyPermission, requirePermission } from "./lib/auth";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import {
  findOrganizationBySlug,
  isOrganizationOperational,
  isValidSlug,
  normalizeSlug,
} from "./lib/organizations";
import { hasPermission } from "./permissions";
import { BairroRepository } from "./repositories/BairroRepository";
import type { BairroService } from "./domain/services/BairroService";
import { BairroValidator } from "./domain/validation/BairroValidator";

const bairroSummaryValidator = v.object({
  _id: v.id("bairros"),
  nome: v.string(),
  ativo: v.boolean(),
  criado_em: v.number(),
  atualizado_em: v.optional(v.number()),
});

const bairroOptionValidator = v.object({
  _id: v.id("bairros"),
  nome: v.string(),
});

function matchesPrefix(nome: string, prefix: string): boolean {
  return nome.toLowerCase().startsWith(prefix.toLowerCase());
}

export const list = orgQuery({
  args: {
    search: v.optional(v.string()),
    ativo: v.optional(v.boolean()),
  },
  returns: v.array(bairroSummaryValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "bairros.manage")) {
      throw forbidden();
    }

    const search = args.search?.trim().toLowerCase();
    const bairros = await BairroRepository.fromContext(ctx).list(organizationId);

    return bairros
      .filter((bairro) => {
        if (args.ativo !== undefined && bairro.ativo !== args.ativo) {
          return false;
        }
        if (search && !bairro.nome.toLowerCase().includes(search)) {
          return false;
        }
        return true;
      })
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((bairro) => ({
        _id: bairro._id,
        nome: bairro.nome,
        ativo: bairro.ativo,
        criado_em: bairro.criado_em,
        atualizado_em: bairro.atualizado_em,
      }));
  },
});

export const search = orgQuery({
  args: {
    prefix: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.array(bairroOptionValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requireAnyPermission(actor, [
      "people.read",
      "people.create",
      "people.edit",
      "bairros.manage",
    ]);

    const prefix = args.prefix?.trim() ?? "";
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
    const bairros = await BairroRepository.fromContext(ctx).list(organizationId);

    return bairros
      .filter(
        (bairro) =>
          bairro.ativo && (prefix === "" || matchesPrefix(bairro.nome, prefix)),
      )
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .slice(0, limit)
      .map((bairro) => ({
        _id: bairro._id,
        nome: bairro.nome,
      }));
  },
});

/** Lista pública de bairros ativos da ONG identificada pelo slug. */
export const listPublicOptions = query({
  args: {
    slug: v.string(),
  },
  returns: v.array(bairroOptionValidator),
  handler: async (ctx, args) => {
    const normalized = normalizeSlug(args.slug);
    if (!isValidSlug(normalized)) {
      return [];
    }
    const organization = await findOrganizationBySlug(ctx, normalized);
    if (!organization || !isOrganizationOperational(organization)) {
      return [];
    }
    const bairros = await BairroRepository.fromContext(ctx).list(organization._id);

    return bairros
      .filter((bairro) => bairro.ativo)
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((bairro) => ({
        _id: bairro._id,
        nome: bairro.nome,
      }));
  },
});

export const create = orgMutation({
  args: {
    nome: v.string(),
  },
  returns: v.id("bairros"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "bairros.manage");

    const bairro = Bairro.create(args.nome);
    const repository = BairroRepository.fromContext(ctx);
    const service: BairroService = new BairroValidator(repository, repository);
    const bairroId = await service.save(organizationId, bairro);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "bairros.create",
      entityType: "bairro",
      entityId: bairroId,
      summary: `Bairro criado: ${bairro.nome}`,
    });

    return bairroId;
  },
});

export const setActive = orgMutation({
  args: {
    bairroId: v.id("bairros"),
    ativo: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "bairros.manage");

    const repository = BairroRepository.fromContext(ctx);
    const record = await repository.findRecordById(args.bairroId);
    if (!record) {
      throw notFound("Bairro");
    }
    if (!record.bairro.setActive(args.ativo)) {
      return null;
    }

    const service: BairroService = new BairroValidator(repository, repository);
    await service.update(args.bairroId, record.bairro);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: args.ativo ? "bairros.activate" : "bairros.deactivate",
      entityType: "bairro",
      entityId: args.bairroId,
      summary: `${args.ativo ? "Bairro ativado" : "Bairro desativado"}: ${record.bairro.nome}`,
    });

    return null;
  },
});
