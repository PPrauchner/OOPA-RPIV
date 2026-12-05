import { v } from "convex/values";

import { severityValidator } from "./domainValidators";
import { forbidden, notFound } from "./errors";
import type { AdoptionService } from "./domain/services/AdoptionService";
import { AdoptionValidator } from "./domain/validation/AdoptionValidator";
import { requireAnyPermission, requirePermission } from "./lib/auth";
import { listOrganizationMembers } from "./lib/memberships";
import { hasPermission } from "./permissions";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { AdoptionRepository } from "./repositories/AdoptionRepository";

const personAlertOccurrenceValidator = v.object({
  _id: v.id("occurrences"),
  gravidade: severityValidator,
  data_ocorrencia: v.number(),
  descricao: v.string(),
  dog_nome: v.string(),
});

const personAssessmentValidator = v.object({
  pessoa_nome: v.string(),
  bairro_nome: v.union(v.string(), v.null()),
  alert: v.optional(
    v.object({
      level: v.union(v.literal("none"), v.literal("yellow"), v.literal("red")),
      alta_count: v.number(),
      media_count: v.number(),
      occurrences: v.array(personAlertOccurrenceValidator),
    }),
  ),
});

const evaluatePersonValidator = v.object({
  pessoa: personAssessmentValidator,
  bairro_warning: v.object({
    has_warning: v.boolean(),
    message: v.union(v.string(), v.null()),
    bairro_nome: v.union(v.string(), v.null()),
  }),
});

const ongStaffValidator = v.object({
  _id: v.id("users"),
  nome: v.string(),
  email: v.union(v.string(), v.null()),
});

export const listOngStaff = orgQuery({
  args: {},
  returns: v.array(ongStaffValidator),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    requireAnyPermission(actor, ["occurrences.create_adocao", "adoptions.create"]);

    // A equipe e quem tem vinculo efetivo com esta ONG: quem saiu dela segue
    // com a conta ativa, e o texto livre de `users.organizacao` nao diz de
    // qual ONG a pessoa e.
    const members = await listOrganizationMembers(ctx, organizationId, 200);
    return members
      .map((member) => member.user)
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((user) => ({
        _id: user._id,
        nome: user.nome,
        email: user.email ?? null,
      }));
  },
});

export const evaluatePerson = orgQuery({
  args: {
    dogId: v.id("dogs"),
    personId: v.id("people"),
  },
  returns: evaluatePersonValidator,
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    if (!hasPermission(actor.permissions, "dogs.read")) {
      throw forbidden();
    }
    if (!hasPermission(actor.permissions, "people.read")) {
      throw forbidden();
    }

    const repository = AdoptionRepository.fromContext(ctx, organizationId);
    const dog = await repository.getDog(args.dogId);
    // Recusa da mesma forma que "não existe" para não revelar recursos alheios
    if (!dog || dog.organization_id !== organizationId) {
      throw notFound("Cão");
    }

    const person = await repository.getPerson(args.personId);
    if (!person || person.organization_id !== organizationId) {
      throw notFound("Pessoa");
    }

    return await repository.evaluatePerson(
      args.dogId,
      args.personId,
      actor.permissions,
    );
  },
});

export const create = orgMutation({
  args: {
    dogId: v.id("dogs"),
    personId: v.id("people"),
    data_adocao: v.number(),
    numero_termo_adocao: v.string(),
    responsavel_ong_user_id: v.id("users"),
    condicoes_adocao: v.string(),
    observacoes_adocao: v.optional(v.string()),
    confirmou_documentos: v.boolean(),
    confirmou_orientacoes: v.boolean(),
    termo_adocao_storage_id: v.optional(v.id("_storage")),
    descricao: v.optional(v.string()),
    photo_storage_ids: v.optional(v.array(v.id("_storage"))),
  },
  returns: v.id("occurrences"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requireAnyPermission(actor, ["occurrences.create_adocao", "adoptions.create"]);

    const repository = AdoptionRepository.fromContext(ctx, organizationId);
    const service: AdoptionService = new AdoptionValidator(
      repository,
      repository,
      organizationId,
    );
    return await service.create(actor, args);
  },
});

export const returnToOng = orgMutation({
  args: {
    dogId: v.id("dogs"),
    descricao: v.string(),
    data_ocorrencia: v.optional(v.number()),
    photo_storage_ids: v.array(v.id("_storage")),
  },
  returns: v.id("occurrences"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "occurrences.create_adocao");

    const repository = AdoptionRepository.fromContext(ctx, organizationId);
    const service: AdoptionService = new AdoptionValidator(
      repository,
      repository,
      organizationId,
    );
    return await service.returnToOng(actor, args);
  },
});

export const transferTutor = orgMutation({
  args: {
    dogId: v.id("dogs"),
    newPersonId: v.id("people"),
    descricao: v.string(),
    data_ocorrencia: v.optional(v.number()),
    photo_storage_ids: v.optional(v.array(v.id("_storage"))),
  },
  returns: v.id("occurrences"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "occurrences.create_adocao");

    const repository = AdoptionRepository.fromContext(ctx, organizationId);
    const service: AdoptionService = new AdoptionValidator(
      repository,
      repository,
      organizationId,
    );
    return await service.transferTutor(actor, args);
  },
});
