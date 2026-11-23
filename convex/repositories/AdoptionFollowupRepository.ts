import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { AdoptionFollowup, type AdoptionFollowupStatus } from "../domain/entities/AdoptionFollowup";
import type {
  AdoptionFollowupLookup,
  AdoptionFollowupRecord,
  AdoptionFollowupService,
  RegisterContactInput,
} from "../domain/services/AdoptionFollowupService";
import { createAdoptionFollowupVisit } from "../lib/adoptions";
import { isActiveOrganizationMember, listOrganizationUsers } from "../lib/memberships";
import { recordAudit } from "../audit";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

function toRecord(document: Doc<"adoption_followups">): AdoptionFollowupRecord {
  return {
    id: document._id,
    document,
    followup: AdoptionFollowup.fromDocument(document),
  };
}

/**
 * «repository» Único ponto de acesso ao banco para a tabela `adoption_followups`.
 * Recebe o `db` e a organização ativa (ou undefined para rotinas automáticas cross-ONG).
 */
export class AdoptionFollowupRepository
  implements AdoptionFollowupService, AdoptionFollowupLookup
{
  private readonly db: DatabaseReader | DatabaseWriter;
  private readonly organizationId?: Id<"organizations">;

  constructor(
    db: DatabaseReader | DatabaseWriter,
    organizationId?: Id<"organizations">,
  ) {
    this.db = db;
    this.organizationId = organizationId;
  }

  public static fromContext(
    context: DatabaseContext,
    organizationId?: Id<"organizations">,
  ): AdoptionFollowupRepository {
    return new AdoptionFollowupRepository(context.db, organizationId);
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("Operação de escrita indisponível em contexto de leitura.");
    }
    return this.db;
  }

  async findById(id: Id<"adoption_followups">): Promise<AdoptionFollowupRecord | null> {
    const document = await this.db.get("adoption_followups", id);
    if (!document) {
      return null;
    }
    if (this.organizationId && document.organization_id !== this.organizationId) {
      return null;
    }
    return toRecord(document);
  }

  async save(
    organizationId: Id<"organizations">,
    followup: AdoptionFollowup,
    actorId?: Id<"users">,
  ): Promise<Id<"adoption_followups">> {
    return await this.writer().insert("adoption_followups", {
      organization_id: organizationId,
      ...followup.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  async update(
    id: Id<"adoption_followups">,
    followup: AdoptionFollowup,
    actorId?: Id<"users">,
  ): Promise<void> {
    const now = Date.now();
    await this.writer().patch(id, {
      ...followup.toDocument(),
      atualizado_em: now,
      atualizado_por: actorId,
    });
  }

  async list(
    paginationOpts: PaginationOptions,
    dogId?: Id<"dogs">,
    status?: AdoptionFollowupStatus,
  ): Promise<PaginationResult<Doc<"adoption_followups">>> {
    if (!this.organizationId) {
      throw new Error("Listagem exige escopo de organização.");
    }
    const followups = this.db.query("adoption_followups");
    const baseQuery = dogId
      ? followups.withIndex("by_organization_and_dog_and_due", (q) =>
          q.eq("organization_id", this.organizationId!).eq("dog_id", dogId),
        )
      : status
        ? followups.withIndex("by_organization_and_status_and_due", (q) =>
            q.eq("organization_id", this.organizationId!).eq("status", status),
          )
        : followups.withIndex("by_organization_and_due", (q) =>
            q.eq("organization_id", this.organizationId!),
          );

    return await baseQuery.order("asc").paginate(paginationOpts);
  }

  async listDueFollowups(
    organizationId: Id<"organizations">,
    now: number,
    limit = 100,
  ): Promise<Doc<"adoption_followups">[]> {
    return await this.db
      .query("adoption_followups")
      .withIndex("by_organization_and_status_and_due", (q) =>
        q
          .eq("organization_id", organizationId)
          .eq("status", "pendente")
          .lte("data_prevista", now),
      )
      .order("asc")
      .take(limit);
  }

  async findActiveOrganizations(): Promise<Doc<"organizations">[]> {
    return await this.db
      .query("organizations")
      .withIndex("by_situacao", (q) => q.eq("situacao", "ativa"))
      .collect();
  }

  async getDog(dogId: Id<"dogs">): Promise<Doc<"dogs"> | null> {
    return await this.db.get("dogs", dogId);
  }

  async getPerson(personId: Id<"people">): Promise<Doc<"people"> | null> {
    return await this.db.get("people", personId);
  }

  async getAutomationActor(
    followup: Doc<"adoption_followups">,
  ): Promise<Doc<"users"> | null> {
    const adoption = await this.db.get("occurrences", followup.occurrence_id_adocao);
    if (!adoption?.registrado_por) {
      return null;
    }

    const registeredBy = await this.db.get("users", adoption.registrado_por);
    if (!registeredBy) {
      return null;
    }

    const membershipCtx = { db: this.db } as unknown as QueryCtx;
    if (await isActiveOrganizationMember(membershipCtx, registeredBy, followup.organization_id)) {
      return registeredBy;
    }

    const colegas = await listOrganizationUsers(membershipCtx, followup.organization_id);
    return colegas[0] ?? null;
  }

  async registerContact(
    actor: Doc<"users">,
    input: RegisterContactInput,
  ): Promise<null> {
    const record = await this.findById(input.followupId);
    if (!record) {
      throw new Error("Acompanhamento pós-adoção não encontrado");
    }

    const now = Date.now();
    const orgId = this.organizationId ?? record.document.organization_id;

    if (input.status === "contatado") {
      record.followup.registerContact({
        status: "contatado",
        resultado: input.resultado,
        now,
      });
      await this.update(record.id, record.followup, actor._id);

      const nextFollowup = record.followup.buildNextFollowup(now);
      const nextFollowupId = await this.save(orgId, nextFollowup, actor._id);

      const mutationCtx = { db: this.writer() } as unknown as MutationCtx;
      await recordAudit(mutationCtx, {
        organizationId: orgId,
        actorUserId: actor._id,
        action: "adoptionFollowups.register_contact",
        entityType: "adoption_followup",
        entityId: record.id,
        summary: "Contato de pós-adoção registrado",
        metadata: { status: input.status, next_followup_id: nextFollowupId },
      });

      return null;
    }

    const mutationCtx = { db: this.writer() } as unknown as MutationCtx;
    const visitOccurrenceId = await createAdoptionFollowupVisit(mutationCtx, actor, {
      dogId: record.document.dog_id,
      pessoaId: record.document.pessoa_id,
      data_ocorrencia: now,
      descricao: `Acompanhamento pós-adoção sem resposta. ${input.resultado.trim()}`,
    });

    record.followup.registerContact({
      status: "sem_resposta",
      resultado: input.resultado,
      now,
      ocorrenciaVisitaId: visitOccurrenceId,
    });
    await this.update(record.id, record.followup, actor._id);

    await recordAudit(mutationCtx, {
      organizationId: orgId,
      actorUserId: actor._id,
      action: "adoptionFollowups.register_contact",
      entityType: "adoption_followup",
      entityId: record.id,
      summary: "Contato de pós-adoção encerrado sem resposta",
      metadata: { status: input.status, ocorrencia_visita_id: visitOccurrenceId },
    });
    await recordAudit(mutationCtx, {
      organizationId: orgId,
      actorUserId: actor._id,
      action: "adoptionFollowups.auto_visit",
      entityType: "adoption_followup",
      entityId: record.id,
      summary: "Visita de acompanhamento criada após contato sem resposta",
      metadata: { ocorrencia_visita_id: visitOccurrenceId },
    });

    return null;
  }
}
