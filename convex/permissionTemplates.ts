import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";
import { orgMutation, orgQuery, type OrgMutationCtx } from "./lib/orgFunctions";
import { recordAudit } from "./audit";
import { conflict, notFound, validationError } from "./errors";
import { requirePermission } from "./lib/auth";
import {
  modulePermissionMapValidator,
  permissionValidator,
  permissionsToModuleMap,
  PERMISSION_CATALOG,
  type Permission,
} from "./permissions";

const templateValidator = v.object({
  _id: v.id("permission_templates"),
  nome: v.string(),
  descricao: v.string(),
  permissions: v.array(permissionValidator),
  moduleMap: modulePermissionMapValidator,
  ativo: v.boolean(),
  criado_em: v.number(),
});

async function validateName(
  ctx: OrgMutationCtx,
  value: string,
  templateId?: Id<"permission_templates">,
) {
  const nome = value.trim();
  if (!nome) throw validationError("Nome obrigatório.");

  const templates = ctx.db
    .query("permission_templates")
    .withIndex("by_organization", (q) => q.eq("organization_id", ctx.organizationId));
  for await (const template of templates) {
    if (
      template._id !== templateId &&
      template.nome.toLowerCase() === nome.toLowerCase()
    ) {
      throw conflict("Já existe um template com este nome.");
    }
  }
  return nome;
}

function validatePermissions(permissions: string[]): Permission[] {
  const allowed = new Set<string>(PERMISSION_CATALOG);
  for (const permission of permissions) {
    if (!allowed.has(permission)) {
      throw validationError(`Permissao invalida: ${permission}`);
    }
  }
  return permissions as Permission[];
}

function toTemplate(template: {
  _id: Id<"permission_templates">;
  nome: string;
  descricao: string;
  permissions: Permission[];
  ativo: boolean;
  criado_em: number;
}) {
  return {
    _id: template._id,
    nome: template.nome,
    descricao: template.descricao,
    permissions: template.permissions,
    ativo: template.ativo,
    criado_em: template.criado_em,
    moduleMap: permissionsToModuleMap(template.permissions),
  };
}

export const listForInvite = orgQuery({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("permission_templates"),
      nome: v.string(),
      descricao: v.string(),
      moduleMap: modulePermissionMapValidator,
    }),
  ),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "users.invite");

    const templates = await ctx.db
      .query("permission_templates")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .collect();
    return templates
      .filter((template) => template.ativo)
      .map((template) => ({
        _id: template._id,
        nome: template.nome,
        descricao: template.descricao,
        moduleMap: permissionsToModuleMap(template.permissions),
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  },
});

export const list = orgQuery({
  args: {
    search: v.optional(v.string()),
    ativo: v.optional(v.boolean()),
  },
  returns: v.array(templateValidator),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "templates.manage");

    const search = args.search?.trim().toLowerCase();
    const templates = await ctx.db
      .query("permission_templates")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .collect();

    return templates
      .filter((template) => {
        if (args.ativo !== undefined && template.ativo !== args.ativo) {
          return false;
        }
        if (!search) {
          return true;
        }
        return (
          template.nome.toLowerCase().includes(search) ||
          template.descricao.toLowerCase().includes(search)
        );
      })
      .map((template) => toTemplate(template))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  },
});

export const get = orgQuery({
  args: { templateId: v.id("permission_templates") },
  returns: templateValidator,
  handler: async (ctx, args) => {
    const actor = ctx.user;
    requirePermission(actor, "templates.manage");

    const template = await ctx.db.get("permission_templates", args.templateId);
    if (!template) {
      throw notFound("Template de permissão");
    }

    return toTemplate(template);
  },
});

export const create = orgMutation({
  args: {
    nome: v.string(),
    descricao: v.string(),
    permissions: v.array(permissionValidator),
  },
  returns: v.id("permission_templates"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "templates.manage");

    const nome = await validateName(ctx, args.nome);

    const now = Date.now();
    const permissions = validatePermissions(args.permissions);
    const templateId = await ctx.db.insert("permission_templates", {
      organization_id: organizationId,
      nome,
      descricao: args.descricao.trim(),
      permissions,
      ativo: true,
      criado_em: now,
      criado_por: actor._id,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "templates.create",
      entityType: "permission_template",
      entityId: templateId,
      summary: `Template criado: ${nome}`,
    });

    return templateId;
  },
});

export const update = orgMutation({
  args: {
    templateId: v.id("permission_templates"),
    nome: v.string(),
    descricao: v.string(),
    permissions: v.array(permissionValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "templates.manage");

    const template = await ctx.db.get("permission_templates", args.templateId);
    if (!template) {
      throw notFound("Template de permissão");
    }

    const nome = await validateName(ctx, args.nome, args.templateId);
    const permissions = validatePermissions(args.permissions);

    await ctx.db.patch(args.templateId, {
      nome,
      descricao: args.descricao.trim(),
      permissions,
      atualizado_em: Date.now(),
      atualizado_por: actor._id,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "templates.update",
      entityType: "permission_template",
      entityId: args.templateId,
      summary: `Template atualizado: ${nome}`,
    });

    return null;
  },
});

export const duplicate = orgMutation({
  args: { templateId: v.id("permission_templates") },
  returns: v.id("permission_templates"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "templates.manage");

    const template = await ctx.db.get("permission_templates", args.templateId);
    if (!template) {
      throw notFound("Template de permissão");
    }

    const now = Date.now();
    const nome = `${template.nome} (copia)`;
    const templateId = await ctx.db.insert("permission_templates", {
      organization_id: organizationId,
      nome,
      descricao: template.descricao,
      permissions: template.permissions,
      ativo: true,
      criado_em: now,
      criado_por: actor._id,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "templates.duplicate",
      entityType: "permission_template",
      entityId: templateId,
      summary: `Template duplicado de ${template.nome}`,
    });

    return templateId;
  },
});

export const setActive = orgMutation({
  args: {
    templateId: v.id("permission_templates"),
    ativo: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "templates.manage");

    const template = await ctx.db.get("permission_templates", args.templateId);
    if (!template) {
      throw notFound("Template de permissão");
    }

    await ctx.db.patch(args.templateId, {
      ativo: args.ativo,
      atualizado_em: Date.now(),
      atualizado_por: actor._id,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: args.ativo ? "templates.activate" : "templates.deactivate",
      entityType: "permission_template",
      entityId: args.templateId,
      summary: `${args.ativo ? "Ativado" : "Desativado"} template ${template.nome}`,
    });

    return null;
  },
});
