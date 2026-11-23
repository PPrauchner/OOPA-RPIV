import { v, type Infer } from "convex/values";

import { recordAudit } from "./audit";
import { OrganizationProfile } from "./domain/entities/OrganizationProfile";
import type { OrganizationProfileService } from "./domain/services/OrganizationProfileService";
import { OrganizationProfileValidator } from "./domain/validation/OrganizationProfileValidator";
import { requirePermission } from "./lib/auth";
import { validateImageStorage } from "./lib/storage";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { BairroRepository } from "./repositories/BairroRepository";
import { OrganizationProfileRepository } from "./repositories/OrganizationProfileRepository";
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
  handler: async (ctx): Promise<Infer<typeof organizationValidator>> => {
    const { organization, organizationId } = ctx;

    const record = await new OrganizationProfileRepository(ctx.db).findByOrganization(
      organizationId,
    );
    if (!record) {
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

    const settings = record.profile.toDocument();
    const bairro = settings.bairro_id
      ? await new BairroRepository(ctx.db).findById(settings.bairro_id)
      : null;

    return {
      ...settings,
      _id: record.id,
      bairro_nome: bairro?.nome ?? null,
      logo_url: settings.logo_storage_id
        ? await ctx.storage.getUrl(settings.logo_storage_id)
        : null,
      cor_marca: settings.cor_marca ?? null,
      cor_superficie: settings.cor_superficie ?? null,
      atualizado_em: record.atualizadoEm,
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

    const profile = (
      await new OrganizationProfileRepository(ctx.db).findByOrganization(organizationId)
    )?.profile;

    return {
      nome_exibido: profile ? profile.displayName(organization.nome) : organization.nome,
      logo_url: profile?.logoStorageId ? await ctx.storage.getUrl(profile.logoStorageId) : null,
      cor_marca: profile?.corMarca?.value ?? null,
      cor_superficie: profile?.corSuperficie?.value ?? null,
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

    // «controller»: entidade (presença e formato) → validator (CNPJ de outra
    // ONG, bairro ativo) → repository (grava a linha única da ficha).
    const profile = OrganizationProfile.create(args);

    if (args.logo_storage_id) {
      await validateImageStorage(ctx, args.logo_storage_id);
    }

    const service: OrganizationProfileService = new OrganizationProfileValidator(
      {
        organizations: new OrganizationRepository(ctx.db),
        bairros: new BairroRepository(ctx.db),
      },
      new OrganizationProfileRepository(ctx.db),
    );
    const settingsId = await service.save(organizationId, profile, actor._id);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "organization.update",
      entityType: "organization_settings",
      entityId: settingsId,
      summary: `Dados da ONG atualizados: ${profile.razaoSocial}`,
    });

    return settingsId;
  },
});
