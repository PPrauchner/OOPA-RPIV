import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import { recordAudit } from "./audit";
import { Occurrence } from "./domain/entities/Occurrence";
import type { OccurrenceWriter } from "./domain/repositories/OccurrenceWriter";
import { OccurrenceValidator } from "./domain/validation/OccurrenceValidator";
import { publicReportStatusValidator } from "./domainValidators";
import { forbidden, notFound, validationError } from "./errors";
import {
  findOrganizationBySlug,
  isOrganizationOperational,
  isValidSlug,
  normalizeSlug,
  resolvePublicOrganization,
} from "./lib/organizations";
import { requireOccurrenceTypeByName } from "./lib/occurrences";
import { normalizePaginationOpts } from "./lib/pagination";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { MAX_PUBLIC_REPORT_PHOTOS, validateImageStorage } from "./lib/storage";
import { privateFilePath, registerPrivateFile } from "./lib/privateFiles";
import { BairroRepository } from "./repositories/BairroRepository";
import { OccurrenceRepository } from "./repositories/OccurrenceRepository";
import { OccurrenceTypeRepository } from "./repositories/OccurrenceTypeRepository";
import { PublicReportRepository } from "./repositories/PublicReportRepository";
import { hasPermission } from "./permissions";
// Portal público (ADR 0001): `createUploadUrl`, `create`, `publicBrand` e `portalStatus` são o formulário de
// denúncia em `/o/{slug}/denuncia`, usado por visitantes não logados — resolvem a ONG
// por `resolvePublicOrganization` com o slug da URL, não por um vínculo autenticado. Ficam de
// fora de `orgMutation`/`orgQuery` de propósito (ver o cabeçalho de
// convex/lib/orgFunctions.ts para as outras exceções declaradas).
// eslint-disable-next-line no-restricted-imports -- ver comentário acima
import { mutation, query } from "./_generated/server";

/** Teto do contador da fila de triagem; acima disso a UI mostra "99+". */
const PENDING_COUNT_CAP = 99;

const MAX_DESCRIPTION_LENGTH = 4000;
const MAX_SHORT_TEXT_LENGTH = 200;

const publicReportSummaryValidator = v.object({
  _id: v.id("public_reports"),
  nome_denunciante: v.optional(v.string()),
  contato: v.optional(v.string()),
  tipo_denuncia: v.string(),
  descricao: v.string(),
  bairro_id: v.optional(v.id("bairros")),
  bairro_nome: v.union(v.string(), v.null()),
  local_descricao: v.optional(v.string()),
  status: publicReportStatusValidator,
  photo_urls: v.array(v.string()),
  occurrence_id_gerada: v.optional(v.id("occurrences")),
  criado_em: v.number(),
});

/**
 * URL assinada de upload sem autenticação: o portal público de denúncia
 * (`/o/{slug}/denuncia`) é usado por visitantes não logados. Decisão confirmada
 * (docs/sistema/ajustes-cliente-modulos.md secao 4.1): sem protecao anti-spam na v1.
 */
export const createUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    slug: v.string(),
    nome_denunciante: v.optional(v.string()),
    contato: v.optional(v.string()),
    tipo_denuncia: v.string(),
    descricao: v.string(),
    bairro_id: v.optional(v.id("bairros")),
    local_descricao: v.optional(v.string()),
    photo_storage_ids: v.array(v.id("_storage")),
  },
  returns: v.id("public_reports"),
  handler: async (ctx, args) => {
    const organizationId = (await resolvePublicOrganization(ctx, args.slug))._id;
    const descricao = args.descricao.trim();
    if (!descricao) {
      throw validationError("Descrição obrigatória.");
    }
    if (descricao.length > MAX_DESCRIPTION_LENGTH) {
      throw validationError(
        `Descrição deve ter no máximo ${MAX_DESCRIPTION_LENGTH} caracteres.`,
      );
    }

    const tipoDenuncia = args.tipo_denuncia.trim();
    if (!tipoDenuncia) {
      throw validationError("Tipo de denúncia obrigatório.");
    }

    const nomeDenunciante = args.nome_denunciante?.trim() || undefined;
    if (nomeDenunciante && nomeDenunciante.length > MAX_SHORT_TEXT_LENGTH) {
      throw validationError("Nome muito longo.");
    }

    const contato = args.contato?.trim() || undefined;
    if (contato && contato.length > MAX_SHORT_TEXT_LENGTH) {
      throw validationError("Contato muito longo.");
    }

    const localDescricao = args.local_descricao?.trim() || undefined;
    if (localDescricao && localDescricao.length > MAX_SHORT_TEXT_LENGTH) {
      throw validationError("Descrição do local muito longa.");
    }

    if (args.photo_storage_ids.length > MAX_PUBLIC_REPORT_PHOTOS) {
      throw validationError(`Envie no máximo ${MAX_PUBLIC_REPORT_PHOTOS} fotos.`);
    }

    if (args.bairro_id) {
      const bairro = await ctx.db.get("bairros", args.bairro_id);
      if (!bairro?.ativo || bairro.organization_id !== organizationId) {
        throw validationError("Bairro inválido ou inativo.");
      }
    }

    for (const storageId of args.photo_storage_ids) {
      await validateImageStorage(ctx, storageId);
      await registerPrivateFile(ctx, organizationId, storageId, "public_report_photo");
    }

    return await ctx.db.insert("public_reports", {
      organization_id: organizationId,
      nome_denunciante: nomeDenunciante,
      contato,
      tipo_denuncia: tipoDenuncia,
      descricao,
      bairro_id: args.bairro_id,
      local_descricao: localDescricao,
      fotos: args.photo_storage_ids,
      status: "novo",
      criado_em: Date.now(),
    });
  },
});

const publicBrandValidator = v.object({
  nome_exibido: v.string(),
  logo_url: v.union(v.string(), v.null()),
  cor_marca: v.union(v.string(), v.null()),
});

/**
 * A marca da ONG no portal público (/o/{slug}/denuncia).
 * Resolvida pelo slug da URL, sem autenticação, expondo estritamente
 * a identidade visual e o nome público da organização.
 */
export const publicBrand = query({
  args: {
    slug: v.string(),
  },
  returns: v.union(publicBrandValidator, v.null()),
  handler: async (ctx, args) => {
    const normalized = normalizeSlug(args.slug);
    if (!isValidSlug(normalized)) {
      return null;
    }

    const organization = await findOrganizationBySlug(ctx, normalized);
    if (!organization || !isOrganizationOperational(organization)) {
      return null;
    }

    const settings = await ctx.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organization._id))
      .unique();

    return {
      nome_exibido: settings?.nome_fantasia?.trim() || organization.nome,
      logo_url: settings?.logo_storage_id
        ? await ctx.storage.getUrl(settings.logo_storage_id)
        : null,
      cor_marca: settings?.cor_marca ?? null,
    };
  },
});

const portalStatusValidator = v.union(
  v.object({
    status: v.literal("active"),
    nome: v.string(),
    nome_exibido: v.string(),
  }),
  v.object({
    status: v.literal("suspended"),
    nome: v.string(),
    nome_exibido: v.string(),
  }),
  v.object({
    status: v.literal("not_found"),
  }),
);

/**
 * Consulta pública do status do canal de denúncias da ONG pelo slug.
 * Permite ao portal público exibir mensagens de erro adequadas e distintas
 * para slug inválido/inexistente e para ONG suspensa (Decisão D27),
 * impedindo a renderização do formulário nessas condições (Issue #46).
 */
export const portalStatus = query({
  args: {
    slug: v.string(),
  },
  returns: portalStatusValidator,
  handler: async (ctx, args) => {
    const normalized = normalizeSlug(args.slug);
    if (!isValidSlug(normalized)) {
      return { status: "not_found" as const };
    }

    const organization = await findOrganizationBySlug(ctx, normalized);
    if (!organization) {
      return { status: "not_found" as const };
    }

    const settings = await ctx.db
      .query("organization_settings")
      .withIndex("by_organization", (q) => q.eq("organization_id", organization._id))
      .unique();

    const nomeExibido = settings?.nome_fantasia?.trim() || organization.nome;

    if (organization.situacao === "suspensa") {
      return {
        status: "suspended" as const,
        nome: organization.nome,
        nome_exibido: nomeExibido,
      };
    }

    return {
      status: "active" as const,
      nome: organization.nome,
      nome_exibido: nomeExibido,
    };
  },
});

export const list = orgQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(publicReportStatusValidator),
  },
  returns: v.object({
    page: v.array(publicReportSummaryValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "public_reports.triage")) {
      throw forbidden();
    }

    const paginationOpts = normalizePaginationOpts(args.paginationOpts);
    const status = args.status;
    const baseQuery = status
      ? ctx.db
          .query("public_reports")
          .withIndex("by_organization_and_status", (q) =>
            q.eq("organization_id", organizationId).eq("status", status),
          )
      : ctx.db
          .query("public_reports")
          .withIndex("by_organization_and_criado_em", (q) =>
            q.eq("organization_id", organizationId),
          );

    const result = await baseQuery.order("desc").paginate(paginationOpts);

    const page = await Promise.all(
      result.page.map(async (report) => {
        const bairro = report.bairro_id
          ? await ctx.db.get("bairros", report.bairro_id)
          : null;
        const photoUrls = (
          await Promise.all(
            report.fotos.map((storageId) =>
              privateFilePath(ctx, organizationId, storageId, "public_report_photo"),
            ),
          )
        ).filter((url): url is string => url !== null);

        return {
          _id: report._id,
          nome_denunciante: report.nome_denunciante,
          contato: report.contato,
          tipo_denuncia: report.tipo_denuncia,
          descricao: report.descricao,
          bairro_id: report.bairro_id,
          bairro_nome: bairro?.nome ?? null,
          local_descricao: report.local_descricao,
          status: report.status,
          photo_urls: photoUrls,
          occurrence_id_gerada: report.occurrence_id_gerada,
          criado_em: report.criado_em,
        };
      }),
    );

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

/**
 * Contador da fila de triagem, para a aba "Denuncias pendentes" mostrar que ha
 * trabalho parado sem obrigar o usuario a entrar nela. Limitado a
 * `PENDING_COUNT_CAP` porque o numero exato acima disso nao muda a decisao.
 */
export const pendingCount = orgQuery({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "public_reports.triage")) {
      throw forbidden();
    }

    const pending = await Promise.all(
      (["novo", "em_analise"] as const).map((status) =>
        ctx.db
          .query("public_reports")
          .withIndex("by_organization_and_status", (q) =>
            q.eq("organization_id", organizationId).eq("status", status),
          )
          .take(PENDING_COUNT_CAP),
      ),
    );

    return Math.min(
      pending.reduce((total, reports) => total + reports.length, 0),
      PENDING_COUNT_CAP,
    );
  },
});

export const convertToOccurrence = orgMutation({
  args: {
    publicReportId: v.id("public_reports"),
    dogId: v.optional(v.id("dogs")),
    data_ocorrencia: v.optional(v.number()),
  },
  returns: v.id("occurrences"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "public_reports.triage")) {
      throw forbidden();
    }

    const reports = PublicReportRepository.fromContext(ctx, organizationId);
    // A denuncia de outra ONG nao existe para esta: converte-la importaria a
    // denuncia e as fotos dela para dentro desta base.
    const report = await reports.findById(args.publicReportId);
    if (!report) {
      throw notFound("Denúncia");
    }
    report.assertCanConvert();

    if (args.dogId) {
      const dog = await ctx.db.get("dogs", args.dogId);
      if (!dog || dog.organization_id !== organizationId) {
        throw notFound("Cão");
      }
    }

    const type = await requireOccurrenceTypeByName(
      ctx,
      organizationId,
      "Denúncia Externa",
    );
    if (!type.ativo) {
      throw validationError(
        'O tipo de ocorrência "Denúncia Externa" está inativo. Reative-o em Configurações para converter denúncias.',
      );
    }

    const occurrences = OccurrenceRepository.fromContext(ctx, organizationId);
    const writer: OccurrenceWriter = new OccurrenceValidator(
      {
        types: OccurrenceTypeRepository.fromContext(ctx, organizationId),
        references: occurrences,
        bairros: BairroRepository.fromContext(ctx),
      },
      occurrences,
      { newRecord: false },
    );
    const occurrenceId = await writer.save(
      organizationId,
      Occurrence.fromPublicReport({
        typeId: type._id,
        gravidade: type.gravidade_padrao,
        descricao: report.occurrenceDescription(),
        dataOcorrencia: args.data_ocorrencia ?? Date.now(),
        dogId: args.dogId,
        bairroId: report.bairroId,
        localDescricao: report.localDescricao,
        photoStorageIds: report.fotos,
      }),
      actor._id,
    );

    report.markConverted(occurrenceId);
    await reports.update(report);

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "public_reports.convert_to_occurrence",
      entityType: "public_report",
      entityId: args.publicReportId,
      summary: `Denúncia convertida em ocorrência ${occurrenceId}`,
      metadata: { occurrence_id: occurrenceId, dog_id: args.dogId },
    });

    return occurrenceId;
  },
});

export const archive = orgMutation({
  args: {
    publicReportId: v.id("public_reports"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "public_reports.triage")) {
      throw forbidden();
    }

    const report = await ctx.db.get("public_reports", args.publicReportId);
    if (!report || report.organization_id !== organizationId) {
      throw notFound("Denúncia");
    }
    if (report.status === "convertido") {
      throw validationError("Denúncia já convertida não pode ser arquivada.");
    }
    if (report.status === "arquivado") {
      return null;
    }

    await ctx.db.patch(args.publicReportId, { status: "arquivado" });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "public_reports.archive",
      entityType: "public_report",
      entityId: args.publicReportId,
      summary: "Denúncia arquivada",
    });

    return null;
  },
});
