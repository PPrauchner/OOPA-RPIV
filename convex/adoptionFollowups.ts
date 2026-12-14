import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import {
  adoptionFollowupStatusValidator,
  dogSpeciesValidator,
} from "./domainValidators";
import { notFound } from "./errors";
import { requirePermission } from "./lib/auth";
import { fanOutNotification } from "./lib/notifications";
import { hasPermission } from "./permissions";
import { AdoptionFollowupRepository } from "./repositories/AdoptionFollowupRepository";
import type { AdoptionFollowupService } from "./domain/services/AdoptionFollowupService";
import { AdoptionFollowupValidator } from "./domain/validation/AdoptionFollowupValidator";
import {
  DAY_IN_MS,
  ESCALATION_AFTER_DAYS,
} from "./domain/entities/AdoptionFollowup";
// Builder interno (ADR 0001, issue #72): `runDaily` roda pelo cron, sem conta
// autenticada, e percorre as ONGs ativas tratando cada uma no próprio escopo —
// é cross-ONG por desenho, e o `ctx.db` cru é o que permite isso.
// eslint-disable-next-line no-restricted-imports -- ver comentário acima
import { internalMutation } from "./_generated/server";
import { orgMutation, orgQuery } from "./lib/orgFunctions";

const contactStatusValidator = v.union(
  v.literal("contatado"),
  v.literal("sem_resposta"),
);

const dogSummaryValidator = v.object({
  _id: v.id("dogs"),
  nome: v.string(),
  especie: v.optional(dogSpeciesValidator),
  microchip: v.optional(v.string()),
});

const personSummaryValidator = v.object({
  _id: v.id("people"),
  nome_completo: v.string(),
  telefone: v.optional(v.string()),
  email: v.optional(v.string()),
});

const followupItemValidator = v.object({
  _id: v.id("adoption_followups"),
  dog_id: v.id("dogs"),
  pessoa_id: v.id("people"),
  occurrence_id_adocao: v.id("occurrences"),
  data_prevista: v.number(),
  sequencia: v.number(),
  status: adoptionFollowupStatusValidator,
  tentativas: v.number(),
  ultima_tentativa_em: v.optional(v.number()),
  resultado: v.optional(v.string()),
  notificado_em: v.optional(v.number()),
  ocorrencia_visita_id: v.optional(v.id("occurrences")),
  dog: v.union(dogSummaryValidator, v.null()),
  pessoa: v.union(personSummaryValidator, v.null()),
  atraso_dias: v.number(),
});

const listReturnValidator = v.object({
  page: v.array(followupItemValidator),
  isDone: v.boolean(),
  continueCursor: v.string(),
});

export const list = orgQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    dogId: v.optional(v.id("dogs")),
    status: v.optional(adoptionFollowupStatusValidator),
    agora: v.number(),
  },
  returns: listReturnValidator,
  handler: async (ctx, args) => {
    const actor = ctx.user;
    requirePermission(actor, "adoptions.read");

    const repository = AdoptionFollowupRepository.fromContext(ctx, ctx.organizationId);
    const result = await repository.list(args.paginationOpts, args.dogId, args.status);

    // O índice já restringe o animal ou o status; só o status pedido junto
    // com o animal fica de fora dele e precisa do filtro na página.
    const visibleFollowups = args.status
      ? result.page.filter((followup) => followup.status === args.status)
      : result.page;

    const page = await Promise.all(
      visibleFollowups.map((followup) =>
        repository.buildFollowupItem(
          followup,
          args.agora,
          hasPermission(actor.permissions, "people.read_sensitive"),
        ),
      ),
    );

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const get = orgQuery({
  args: {
    followupId: v.id("adoption_followups"),
    agora: v.number(),
  },
  returns: v.union(followupItemValidator, v.null()),
  handler: async (ctx, args) => {
    const actor = ctx.user;
    requirePermission(actor, "adoptions.read");

    const repository = AdoptionFollowupRepository.fromContext(ctx, ctx.organizationId);
    const record = await repository.findById(args.followupId);
    if (!record) {
      return null;
    }

    // O acompanhamento é da ONG que o gravou — não da afiliação em texto livre
    // de quem registrou a adoção, que acompanha a conta entre ONGs.
    if (record.document.organization_id !== ctx.organizationId) {
      throw notFound("Acompanhamento pós-adoção");
    }

    return await repository.buildFollowupItem(
      record.document,
      args.agora,
      hasPermission(actor.permissions, "people.read_sensitive"),
    );
  },
});

export const registerContact = orgMutation({
  args: {
    followupId: v.id("adoption_followups"),
    status: contactStatusValidator,
    resultado: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "adoptions.manage");

    const repository = AdoptionFollowupRepository.fromContext(ctx, organizationId);
    const service: AdoptionFollowupService = new AdoptionFollowupValidator(
      repository,
      repository,
    );
    return await service.registerContact(actor, args);
  },
});

export const runDaily = internalMutation({
  args: { agora: v.optional(v.number()) },
  returns: v.object({ notified: v.number(), automaticVisits: v.number() }),
  handler: async (ctx, args) => {
    const now = args.agora ?? Date.now();
    const repository = AdoptionFollowupRepository.fromContext(ctx);
    const organizations = await repository.findActiveOrganizations();

    let notified = 0;
    let automaticVisits = 0;

    // A rotina não tem usuário autenticado, então percorre as ONGs ativas e
    // trata cada uma dentro do próprio escopo.
    for (const organization of organizations) {
      const organizationId = organization._id;
      const dueFollowups = await repository.listDueFollowups(organizationId, now);

      for (const followup of dueFollowups) {
        const actor = await repository.getAutomationActor(followup);
        if (!actor) {
          continue;
        }

        const [dog, person] = await Promise.all([
          repository.getDog(followup.dog_id),
          repository.getPerson(followup.pessoa_id),
        ]);
        if (!dog || !person) {
          continue;
        }

        const escalatedAt = followup.data_prevista + ESCALATION_AFTER_DAYS * DAY_IN_MS;
        if (now >= escalatedAt) {
          await repository.processAutoVisit(actor, followup, dog.nome, now);
          automaticVisits += 1;
          continue;
        }

        if (followup.notificado_em) {
          continue;
        }

        const notificationCount = await fanOutNotification(ctx, {
          organizationId,
          shouldNotify: (user) => hasPermission(user.permissions, "adoptions.manage"),
          tipo: "adoption_followup_due",
          titulo: "Acompanhamento pós-adoção pendente",
          mensagem: `O acompanhamento de ${dog.nome} está vencido e aguarda contato com ${person.nome_completo}.`,
          entidade_tipo: "adoption_followup",
          entidade_id: followup._id,
        });

        await repository.processNotification(
          actor,
          followup._id,
          dog.nome,
          notificationCount,
          now,
        );
        notified += notificationCount;
      }
    }

    return { notified, automaticVisits };
  },
});
