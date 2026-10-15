import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
// Builder interno (ADR 0001, issue #72): `runInitialSeeds` e `syncBairros`
// recebem a ONG explícita do provisionamento, que roda fora de qualquer
// sessão de ONG. `seedAll` e as queries seguem em `orgQuery`/`orgMutation`.
// eslint-disable-next-line no-restricted-imports -- ver comentário acima
import { internalMutation } from "./_generated/server";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { requirePermission } from "./lib/auth";
import { organizationStatusValidator } from "./domainValidators";
import {
  moduleMapToPermissions,
  modulePermissionMapValidator,
  permissionsToModuleMap,
  SEED_PERMISSION_TEMPLATES,
} from "./permissions";

const SEED_OCCURRENCE_TYPES = [
  {
    nome: "Consulta/Visualização",
    categoria: "rotina" as const,
    requer_foto: false,
    gravidade_padrao: "info" as const,
  },
  {
    nome: "Castração",
    categoria: "clinica" as const,
    requer_foto: false,
    gravidade_padrao: "baixa" as const,
  },
  {
    nome: "Vacinação",
    categoria: "clinica" as const,
    requer_foto: false,
    gravidade_padrao: "baixa" as const,
  },
  {
    nome: "Atendimento Veterinário",
    categoria: "clinica" as const,
    requer_foto: false,
    gravidade_padrao: "media" as const,
  },
  {
    nome: "Resgate na Rua",
    categoria: "risco" as const,
    requer_foto: true,
    gravidade_padrao: "media" as const,
  },
  {
    nome: "Devolução a ONG",
    categoria: "adocao" as const,
    requer_foto: true,
    gravidade_padrao: "media" as const,
  },
  {
    nome: "Adoção",
    categoria: "adocao" as const,
    requer_foto: false,
    gravidade_padrao: "baixa" as const,
  },
  {
    nome: "Transferência de Tutor",
    categoria: "adocao" as const,
    requer_foto: false,
    gravidade_padrao: "baixa" as const,
  },
  {
    nome: "Fuga Confirmada",
    categoria: "risco" as const,
    requer_foto: false,
    gravidade_padrao: "alta" as const,
  },
  {
    nome: "Abandono Suspeito",
    categoria: "legal" as const,
    requer_foto: true,
    gravidade_padrao: "alta" as const,
  },
  {
    nome: "Denúncia de Maus-Tratos",
    categoria: "legal" as const,
    requer_foto: true,
    gravidade_padrao: "alta" as const,
  },
  {
    nome: "Óbito",
    categoria: "outro" as const,
    requer_foto: false,
    gravidade_padrao: "alta" as const,
  },
  {
    nome: "Correção/Retificação",
    categoria: "outro" as const,
    requer_foto: false,
    gravidade_padrao: "info" as const,
  },
  {
    nome: "Outro",
    categoria: "outro" as const,
    requer_foto: false,
    gravidade_padrao: "info" as const,
  },
  {
    nome: "Denúncia Externa",
    categoria: "denuncia_externa" as const,
    requer_foto: false,
    gravidade_padrao: "media" as const,
  },
  {
    nome: "Visita de acompanhamento",
    categoria: "rotina" as const,
    requer_foto: false,
    gravidade_padrao: "info" as const,
  },
] as const;

// Bairros de Alegrete/RS (fontes públicas: cepbrasil.org / ruacep.com.br),
// acrescidos de "Zona Rural" e "Não informado" para cobrir casos sem bairro.
const SEED_BAIRROS = [
  "Airton Senna",
  "Alberto Grande",
  "Anita Garibaldi",
  "Assunção",
  "Atlântida",
  "Balneário Caverá",
  "Boa Vista",
  "Canjiqueira",
  "Canudos",
  "Capão do Angico",
  "Capivari",
  "Centenário",
  "Centro",
  "Cidade Alta",
  "Dr. Romário A. de Oliveira",
  "Emílio Zuneda",
  "Favila",
  "Fênix",
  "Fronteira Oeste",
  "Gamino",
  "Getúlio Vargas",
  "Honório Lemos",
  "Ibirapuitã",
  "Independência",
  "Izabel",
  "Jardim Planalto",
  "Joaquim Fonseca Milano",
  "José de Abreu",
  "Kennedy",
  "Lara",
  "Liberdade",
  "Macedo",
  "Medianeira",
  "Militar",
  "Nossa Senhora da Conceição Aparecida",
  "Nova Brasília",
  "Novo Lar",
  "Olhos D'Água de Natal",
  "Prado",
  "Promorar",
  "Restinga",
  "Rui Ramos",
  "Saint Pastous",
  "Sepé Tiaraju",
  "Vera Cruz",
  "Vila Nova",
  "Zona Rural",
  "Não informado",
] as const;

const now = () => Date.now();

async function seedOccurrenceTypes(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
) {
  let inserted = 0;
  for (const type of SEED_OCCURRENCE_TYPES) {
    const existing = await ctx.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId).eq("nome", type.nome),
      )
      .unique();
    if (existing) {
      continue;
    }

    await ctx.db.insert("occurrence_types", {
      organization_id: organizationId,
      ...type,
      ativo: true,
      criado_em: now(),
    });
    inserted += 1;
  }

  return inserted;
}

/**
 * Insere apenas os bairros que ainda não existem (match exato por nome via
 * índice by_nome). Idempotente: pode rodar em deployments já populados sem
 * duplicar e preenchendo os que faltam. Retorna quantos foram inseridos.
 */
async function upsertMissingBairros(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
) {
  let inserted = 0;
  for (const nome of SEED_BAIRROS) {
    const existing = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId).eq("nome", nome),
      )
      .unique();
    if (existing) {
      continue;
    }

    await ctx.db.insert("bairros", {
      organization_id: organizationId,
      nome,
      ativo: true,
      criado_em: now(),
    });
    inserted += 1;
  }

  return inserted;
}

async function seedPermissionTemplates(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
) {
  const existing = await ctx.db
    .query("permission_templates")
    .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
    .first();
  if (existing) {
    return 0;
  }

  for (const template of SEED_PERMISSION_TEMPLATES) {
    await ctx.db.insert("permission_templates", {
      organization_id: organizationId,
      nome: template.nome,
      descricao: template.descricao,
      permissions: moduleMapToPermissions(template.moduleMap),
      ativo: true,
      criado_em: now(),
    });
  }

  return SEED_PERMISSION_TEMPLATES.length;
}

/**
 * Provisiona os catálogos padrão para uma nova ONG:
 * - Tipos de ocorrência (16 padrões da plataforma)
 * - Modelos de permissão (5 templates padrão)
 *
 * Bairros nascem intencionalmente vazios (RF37 / Issue #27), pois dependem
 * da cidade específica de cada organização.
 */
export async function provisionNewOrganization(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
) {
  const occurrenceTypes = await seedOccurrenceTypes(ctx, organizationId);
  const permissionTemplates = await seedPermissionTemplates(ctx, organizationId);

  return { occurrenceTypes, permissionTemplates };
}

/**
 * Mutação interna para provisionar uma organização recém-cadastrada.
 */
export const provisionOrganization = internalMutation({
  args: { organizationId: v.id("organizations") },
  returns: v.object({
    occurrenceTypes: v.number(),
    permissionTemplates: v.number(),
  }),
  handler: async (ctx, args) => {
    return await provisionNewOrganization(ctx, args.organizationId);
  },
});

export const runInitialSeeds = internalMutation({
  args: { organizationId: v.id("organizations") },
  returns: v.object({
    occurrenceTypes: v.number(),
    bairros: v.number(),
    permissionTemplates: v.number(),
  }),
  handler: async (ctx, args) => {
    const organizationId = args.organizationId;
    const occurrenceTypes = await seedOccurrenceTypes(ctx, organizationId);
    const bairros = await upsertMissingBairros(ctx, organizationId);
    const permissionTemplates = await seedPermissionTemplates(ctx, organizationId);

    return { occurrenceTypes, bairros, permissionTemplates };
  },
});

export const syncBairros = internalMutation({
  args: { organizationId: v.id("organizations") },
  returns: v.object({ inserted: v.number() }),
  handler: async (ctx, args) => {
    const inserted = await upsertMissingBairros(ctx, args.organizationId);
    return { inserted };
  },
});

export const seedAll = orgMutation({
  args: {},
  returns: v.object({
    occurrenceTypes: v.number(),
    bairros: v.number(),
    permissionTemplates: v.number(),
  }),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "templates.manage");

    const occurrenceTypes = await seedOccurrenceTypes(ctx, organizationId);
    const bairros = await upsertMissingBairros(ctx, organizationId);
    const permissionTemplates = await seedPermissionTemplates(ctx, organizationId);

    return { occurrenceTypes, bairros, permissionTemplates };
  },
});

export const getSeedSummary = orgQuery({
  args: {},
  returns: v.object({
    occurrenceTypeCount: v.number(),
    bairroCount: v.number(),
    permissionTemplateCount: v.number(),
    permissionCatalogSize: v.number(),
    uiModuleCount: v.number(),
  }),
  handler: async (ctx) => {
    const organizationId = ctx.organizationId;
    const occurrenceTypes = await ctx.db
      .query("occurrence_types")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId),
      )
      .collect();
    const bairros = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId),
      )
      .collect();
    const permissionTemplates = await ctx.db
      .query("permission_templates")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .collect();

    return {
      occurrenceTypeCount: occurrenceTypes.length,
      bairroCount: bairros.length,
      permissionTemplateCount: permissionTemplates.length,
      permissionCatalogSize: 39,
      uiModuleCount: 12,
    };
  },
});

export const getPermissionTemplateMaps = orgQuery({
  args: {},
  returns: v.array(
    v.object({
      nome: v.string(),
      moduleMap: modulePermissionMapValidator,
    }),
  ),
  handler: async (ctx) => {
    const organizationId = ctx.organizationId;
    const templates = await ctx.db
      .query("permission_templates")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .collect();
    return templates.map((template) => ({
      nome: template.nome,
      moduleMap: permissionsToModuleMap(template.permissions),
    }));
  },
});

/**
 * Utilitário de desenvolvimento/testes para alternar a situação de uma ONG pelo slug,
 * ou criá-la se ainda não existir.
 */
export const toggleOrgSituacao = internalMutation({
  args: {
    slug: v.string(),
    situacao: organizationStatusValidator,
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const org = await ctx.db
      .query("organizations")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (!org) {
      await ctx.db.insert("organizations", {
        nome: "ONG " + args.slug.toUpperCase(),
        cidade: "Bagé",
        slug: args.slug,
        situacao: args.situacao,
        criado_em: Date.now(),
      });
      return `Criada ONG ${args.slug} com situacao ${args.situacao}`;
    }
    await ctx.db.patch(org._id, { situacao: args.situacao });
    return `Atualizada ONG ${args.slug} para ${args.situacao}`;
  },
});

