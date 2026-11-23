import { v } from "convex/values";

import { recordAudit } from "./audit";
import { OrganizationSettings } from "./domain/entities/OrganizationSettings";
import { OrganizationSettingsValidator } from "./domain/validation/OrganizationValidator";
import { requirePermission } from "./lib/auth";
import { validateImageStorage } from "./lib/storage";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { OrganizationRepository } from "./repositories/OrganizationRepository";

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
    const repo = new OrganizationRepository(ctx.db);

    const settings = await repo.findSettingsDocByOrgId(organizationId);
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
      ? await repo.findBairroById(settings.bairro_id)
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
    const repo = new OrganizationRepository(ctx.db);

    const settings = await repo.findSettingsDocByOrgId(organizationId);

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

    if (args.logo_storage_id) {
      await validateImageStorage(ctx, args.logo_storage_id);
    }

    const settings = OrganizationSettings.create({
      organizationId,
      razaoSocial: args.razao_social,
      nomeFantasia: args.nome_fantasia,
      cnpj: args.cnpj,
      inscricaoEstadual: args.inscricao_estadual,
      enderecoLogradouro: args.endereco_logradouro,
      enderecoNumero: args.endereco_numero,
      enderecoComplemento: args.endereco_complemento,
      enderecoCep: args.endereco_cep,
      bairroId: args.bairro_id,
      telefone: args.telefone,
      email: args.email,
      logoStorageId: args.logo_storage_id,
      corMarca: args.cor_marca,
      corSuperficie: args.cor_superficie,
    });

    const repo = new OrganizationRepository(ctx.db);
    const service = new OrganizationSettingsValidator(repo, repo);
    const settingsId = await service.save(settings, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "organization.update",
      entityType: "organization_settings",
      entityId: settingsId,
      summary: `Dados da ONG atualizados: ${settings.razaoSocial}`,
    });

    return settingsId;
  },
});
