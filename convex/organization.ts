import { v } from "convex/values";

import { recordAudit } from "./audit";
import {
  isValidBrandColor,
  isValidCnpj,
  normalizeBrandColor,
  normalizeCnpj,
  VALIDATION_MESSAGES,
} from "./domainValidators";
import { validationError } from "./errors";
import { requirePermission } from "./lib/auth";
import { validateImageStorage } from "./lib/storage";
import { orgMutation, orgQuery } from "./lib/orgFunctions";

const organizationValidator = v.object({
  /** `null` enquanto a ONG nao salvou a propria ficha cadastral. */
  _id: v.union(v.id("organization_settings"), v.null()),
  razao_social: v.string(),
  nome_fantasia: v.optional(v.string()),
  cnpj: v.string(),
  inscricao_estadual: v.optional(v.string()),
  endereco_logradouro: v.optional(v.string()),
  endereco_numero: v.optional(v.string()),
  endereco_complemento: v.optional(v.string()),
  endereco_cep: v.optional(v.string()),
  bairro_id: v.optional(v.id("bairros")),
  bairro_nome: v.union(v.string(), v.null()),
  telefone: v.optional(v.string()),
  email: v.optional(v.string()),
  logo_url: v.union(v.string(), v.null()),
  logo_storage_id: v.optional(v.id("_storage")),
  cor_marca: v.union(v.string(), v.null()),
  cor_superficie: v.union(v.string(), v.null()),
  atualizado_em: v.optional(v.number()),
});

/**
 * Dados institucionais da propria ONG (linha unica): a identificacao que sai
 * nos comprovantes e documentos que ela emite. Leitura liberada para qualquer
 * usuario autenticado - nao sao dados sensiveis, e quem emite comprovante nao
 * precisa de `organization.manage`.
 *
 * Enquanto a ONG nao salvou a propria ficha, responde com o que a plataforma
 * preencheu no provisionamento (nome, CNPJ, contato) e `_id: null`: e o ponto
 * de partida que o coordenador revisa e salva.
 */
export const get = orgQuery({
  args: {},
  returns: organizationValidator,
  handler: async (ctx) => {
    const { organization, organizationId } = ctx;

    const settings = await ctx.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .unique();
    if (!settings) {
      return {
        _id: null,
        razao_social: organization.nome,
        cnpj: organization.cnpj ?? "",
        telefone: organization.telefone,
        email: organization.email,
        bairro_nome: null,
        logo_url: null,
        cor_marca: null,
        cor_superficie: null,
      };
    }

    const bairro = settings.bairro_id
      ? await ctx.db.get("bairros", settings.bairro_id)
      : null;

    return {
      _id: settings._id,
      razao_social: settings.razao_social,
      nome_fantasia: settings.nome_fantasia,
      cnpj: settings.cnpj,
      inscricao_estadual: settings.inscricao_estadual,
      endereco_logradouro: settings.endereco_logradouro,
      endereco_numero: settings.endereco_numero,
      endereco_complemento: settings.endereco_complemento,
      endereco_cep: settings.endereco_cep,
      bairro_id: settings.bairro_id,
      bairro_nome: bairro?.nome ?? null,
      telefone: settings.telefone,
      email: settings.email,
      logo_url: settings.logo_storage_id
        ? await ctx.storage.getUrl(settings.logo_storage_id)
        : null,
      logo_storage_id: settings.logo_storage_id,
      cor_marca: settings.cor_marca ?? null,
      cor_superficie: settings.cor_superficie ?? null,
      atualizado_em: settings.atualizado_em,
    };
  },
});

/**
 * A marca da ONG ativa: o que a casca da aplicacao precisa para se apresentar
 * como aquela ONG. Sem exigir `organization.manage` — quem so registra
 * ocorrencia tambem ve o logo no topo da tela.
 *
 * ONG que ainda nao personalizou nada responde com o nome da organizacao e
 * nada mais: e o tema padrao, e a tela precisa funcionar antes da marca
 * existir.
 */
export const brand = orgQuery({
  args: {},
  returns: v.object({
    nome_exibido: v.string(),
    logo_url: v.union(v.string(), v.null()),
    cor_marca: v.union(v.string(), v.null()),
    cor_superficie: v.union(v.string(), v.null()),
  }),
  handler: async (ctx) => {
    const { organization, organizationId } = ctx;

    const settings = await ctx.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .unique();

    return {
      nome_exibido: settings?.nome_fantasia?.trim() || organization.nome,
      logo_url: settings?.logo_storage_id
        ? await ctx.storage.getUrl(settings.logo_storage_id)
        : null,
      cor_marca: settings?.cor_marca ?? null,
      cor_superficie: settings?.cor_superficie ?? null,
    };
  },
});

export const update = orgMutation({
  args: {
    razao_social: v.string(),
    nome_fantasia: v.optional(v.string()),
    cnpj: v.string(),
    inscricao_estadual: v.optional(v.string()),
    endereco_logradouro: v.optional(v.string()),
    endereco_numero: v.optional(v.string()),
    endereco_complemento: v.optional(v.string()),
    endereco_cep: v.optional(v.string()),
    bairro_id: v.optional(v.id("bairros")),
    telefone: v.optional(v.string()),
    email: v.optional(v.string()),
    logo_storage_id: v.optional(v.id("_storage")),
    cor_marca: v.optional(v.string()),
    cor_superficie: v.optional(v.string()),
  },
  returns: v.id("organization_settings"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "organization.manage");

    const razaoSocial = args.razao_social.trim();
    if (!razaoSocial) {
      throw validationError("Razão social obrigatória.");
    }

    const cnpj = normalizeCnpj(args.cnpj);
    if (!isValidCnpj(cnpj)) {
      throw validationError("CNPJ inválido.");
    }

    if (args.bairro_id) {
      const bairro = await ctx.db.get("bairros", args.bairro_id);
      if (!bairro?.ativo) {
        throw validationError("Bairro inválido ou inativo.");
      }
    }

    const corMarca = args.cor_marca?.trim()
      ? normalizeBrandColor(args.cor_marca)
      : undefined;
    if (corMarca && !isValidBrandColor(corMarca)) {
      throw validationError(VALIDATION_MESSAGES.brandColor);
    }

    // Mesmo formato da cor de marca; vazia, a casca volta a seguir a marca.
    const corSuperficie = args.cor_superficie?.trim()
      ? normalizeBrandColor(args.cor_superficie)
      : undefined;
    if (corSuperficie && !isValidBrandColor(corSuperficie)) {
      throw validationError(VALIDATION_MESSAGES.surfaceColor);
    }

    if (args.logo_storage_id) {
      await validateImageStorage(ctx, args.logo_storage_id);
    }

    const payload = {
      organization_id: organizationId,
      razao_social: razaoSocial,
      nome_fantasia: args.nome_fantasia?.trim() || undefined,
      cnpj,
      inscricao_estadual: args.inscricao_estadual?.trim() || undefined,
      endereco_logradouro: args.endereco_logradouro?.trim() || undefined,
      endereco_numero: args.endereco_numero?.trim() || undefined,
      endereco_complemento: args.endereco_complemento?.trim() || undefined,
      endereco_cep: args.endereco_cep?.trim() || undefined,
      bairro_id: args.bairro_id,
      telefone: args.telefone?.trim() || undefined,
      email: args.email?.trim() || undefined,
      logo_storage_id: args.logo_storage_id,
      cor_marca: corMarca,
      cor_superficie: corSuperficie,
      atualizado_em: Date.now(),
      atualizado_por: actor._id,
    };

    // Uma linha por ONG: a ficha cadastral e da organizacao, nao do sistema.
    const existing = await ctx.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
      .unique();
    const settingsId = existing
      ? existing._id
      : await ctx.db.insert("organization_settings", payload);

    if (existing) {
      await ctx.db.patch(existing._id, payload);
    }

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "organization.update",
      entityType: "organization_settings",
      entityId: settingsId,
      summary: `Dados da ONG atualizados: ${razaoSocial}`,
    });

    return settingsId;
  },
});
