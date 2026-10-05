import { v } from "convex/values";

import { recordAudit } from "./audit";
import { forbidden, notFound, validationError, conflict } from "./errors";
import { requireAnyPermission, requirePermission } from "./lib/auth";
import {
  findOrganizationBySlug,
  isOrganizationOperational,
  isValidSlug,
  normalizeSlug,
} from "./lib/organizations";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { hasPermission } from "./permissions";
// Portal público (ADR 0001): o formulário de denúncia em `/denuncia` não
// exige login, então `listPublicOptions` resolve a ONG pelo slug sem autenticação,
// usando as funções individuais (isValidSlug, findOrganizationBySlug,
// isOrganizationOperational) para retornar [] graciosamente em vez de lançar
// exceções — fica de fora de `orgQuery` de propósito (ver o cabeçalho de
// convex/lib/orgFunctions.ts para as outras exceções declaradas).
// eslint-disable-next-line no-restricted-imports -- ver comentário acima
import { query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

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

function normalizeNome(nome: string): string {
  return nome.trim().replace(/\s+/g, " ");
}

async function listBairros(
  ctx: QueryCtx,
  organizationId: Id<"organizations">,
): Promise<Doc<"bairros">[]> {
  return await ctx.db
    .query("bairros")
    .withIndex("by_organization_and_nome", (q) =>
      q.eq("organization_id", organizationId),
    )
    .collect();
}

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
    const bairros = await listBairros(ctx, organizationId);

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
    const bairros = await listBairros(ctx, organizationId);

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

/**
 * Lista de bairros ativos para formulários públicos (sem autenticação),
 * como a denúncia externa em `/o/{slug}/denuncia`. Não aceita busca por prefixo:
 * o volume de bairros é pequeno o suficiente para um select simples.
 */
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
    const bairros = await listBairros(ctx, organization._id);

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

    const nome = normalizeNome(args.nome);
    if (!nome) {
      throw validationError("Nome do bairro obrigatório.");
    }

    const existing = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId).eq("nome", nome),
      )
      .unique();
    if (existing) {
      throw conflict("Já existe um bairro com este nome.");
    }

    const now = Date.now();
    const bairroId = await ctx.db.insert("bairros", {
      organization_id: organizationId,
      nome,
      ativo: true,
      criado_em: now,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "bairros.create",
      entityType: "bairro",
      entityId: bairroId,
      summary: `Bairro criado: ${nome}`,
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

    const bairro = await ctx.db.get("bairros", args.bairroId);
    if (!bairro) {
      throw notFound("Bairro");
    }

    if (bairro.ativo === args.ativo) {
      return null;
    }

    const now = Date.now();
    await ctx.db.patch(args.bairroId, {
      ativo: args.ativo,
      atualizado_em: now,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: args.ativo ? "bairros.activate" : "bairros.deactivate",
      entityType: "bairro",
      entityId: args.bairroId,
      summary: `${args.ativo ? "Bairro ativado" : "Bairro desativado"}: ${bairro.nome}`,
    });

    return null;
  },
});
