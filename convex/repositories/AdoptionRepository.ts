import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { recordAudit } from "../audit";
import type {
  AdoptionLookup,
  AdoptionService,
  CreateAdoptionInput,
  ReturnToOngInput,
  TransferTutorInput,
} from "../domain/services/AdoptionService";
import {
  buildPersonAssessment,
  computeBairroWarning,
  createOccurrenceWithHistory,
} from "../lib/adoptions";
import { createInitialAdoptionFollowup } from "../lib/adoptionFollowups";
import { isActiveOrganizationMember } from "../lib/memberships";
import { validatePdfStorage } from "../lib/storage";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/**
 * «repository» Centraliza os acessos ao banco para o domínio de adoção.
 * Recebe o `db` já escopado pela ONG.
 */
export class AdoptionRepository implements AdoptionService, AdoptionLookup {
  private readonly db: DatabaseReader | DatabaseWriter;
  private readonly organizationId: Id<"organizations">;

  constructor(
    db: DatabaseReader | DatabaseWriter,
    organizationId: Id<"organizations">,
  ) {
    this.db = db;
    this.organizationId = organizationId;
  }

  public static fromContext(
    context: DatabaseContext,
    organizationId: Id<"organizations">,
  ): AdoptionRepository {
    return new AdoptionRepository(context.db, organizationId);
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("Operação de escrita indisponível em contexto de leitura.");
    }
    return this.db;
  }

  async getDog(dogId: Id<"dogs">): Promise<Doc<"dogs"> | null> {
    return await this.db.get("dogs", dogId);
  }

  async getPerson(personId: Id<"people">): Promise<Doc<"people"> | null> {
    return await this.db.get("people", personId);
  }

  async getResponsavel(userId: Id<"users">): Promise<Doc<"users"> | null> {
    return await this.db.get("users", userId);
  }

  async isResponsavelActiveMember(user: Doc<"users">): Promise<boolean> {
    const ctx = { db: this.db } as unknown as QueryCtx;
    return await isActiveOrganizationMember(ctx, user, this.organizationId);
  }

  async validatePdfStorage(storageId: Id<"_storage">): Promise<void> {
    const ctx = { db: this.db } as unknown as QueryCtx;
    await validatePdfStorage(ctx, storageId);
  }

  async evaluatePerson(
    dogId: Id<"dogs">,
    personId: Id<"people">,
    permissions: readonly string[],
  ) {
    const ctx = { db: this.db } as unknown as QueryCtx;
    const assessment = await buildPersonAssessment(
      ctx,
      this.organizationId,
      personId,
      permissions,
    );
    const bairroWarning = await computeBairroWarning(
      ctx,
      this.organizationId,
      dogId,
      personId,
    );
    return { pessoa: assessment, bairro_warning: bairroWarning };
  }

  async create(actor: Doc<"users">, input: CreateAdoptionInput): Promise<Id<"occurrences">> {
    const dog = await this.getDog(input.dogId);
    if (!dog) {
      throw new Error("Cão não encontrado para adoção");
    }
    const person = await this.getPerson(input.personId);
    if (!person) {
      throw new Error("Pessoa não encontrada para adoção");
    }

    const adoptionPayload = {
      data_adocao: input.data_adocao,
      numero_termo_adocao: input.numero_termo_adocao.trim(),
      responsavel_ong_user_id: input.responsavel_ong_user_id,
      condicoes_adocao: input.condicoes_adocao.trim(),
      observacoes_adocao: input.observacoes_adocao?.trim() || undefined,
      confirmou_documentos: input.confirmou_documentos,
      confirmou_orientacoes: input.confirmou_orientacoes,
      termo_adocao_storage_id: input.termo_adocao_storage_id,
    };

    const ctx = { db: this.writer() } as unknown as MutationCtx;
    const occurrenceId = await createOccurrenceWithHistory(ctx, actor, {
      dog,
      typeName: "Adoção",
      descricao:
        input.descricao?.trim() ||
        `Adoção: termo ${adoptionPayload.numero_termo_adocao}`,
      data_ocorrencia: input.data_adocao,
      new_pessoa_id: input.personId,
      adoption_payload: adoptionPayload,
      photo_storage_ids: input.photo_storage_ids ?? [],
      atribuivel_a_pessoa: false,
    });

    const followupId = await createInitialAdoptionFollowup(ctx, {
      organizationId: this.organizationId,
      dogId: input.dogId,
      pessoaId: input.personId,
      occurrenceIdAdocao: occurrenceId,
      dataAdocao: input.data_adocao,
      actorId: actor._id,
    });

    await recordAudit(ctx, {
      organizationId: this.organizationId,
      actorUserId: actor._id,
      action: "adoptions.create",
      entityType: "occurrence",
      entityId: occurrenceId,
      summary: `Adoção registrada: ${dog.nome} para ${person.nome_completo}`,
      metadata: {
        dog_id: input.dogId,
        pessoa_id: input.personId,
        termo_adocao_anexado: Boolean(input.termo_adocao_storage_id),
        adoption_followup_id: followupId,
      },
    });

    await recordAudit(ctx, {
      organizationId: this.organizationId,
      actorUserId: actor._id,
      action: "adoptionFollowups.create",
      entityType: "adoption_followup",
      entityId: followupId,
      summary: `Acompanhamento pós-adoção criado para ${dog.nome}`,
      metadata: { dog_id: input.dogId, pessoa_id: input.personId, sequencia: 1 },
    });

    return occurrenceId;
  }

  async returnToOng(actor: Doc<"users">, input: ReturnToOngInput): Promise<Id<"occurrences">> {
    const dog = await this.getDog(input.dogId);
    if (!dog) {
      throw new Error("Cão não encontrado para devolução");
    }

    const occurredAt = input.data_ocorrencia ?? Date.now();
    const ctx = { db: this.writer() } as unknown as MutationCtx;
    const occurrenceId = await createOccurrenceWithHistory(ctx, actor, {
      dog,
      typeName: "Devolução a ONG",
      descricao: input.descricao.trim(),
      data_ocorrencia: occurredAt,
      photo_storage_ids: input.photo_storage_ids,
    });

    await recordAudit(ctx, {
      organizationId: this.organizationId,
      actorUserId: actor._id,
      action: "adoptions.returnToOng",
      entityType: "occurrence",
      entityId: occurrenceId,
      summary: `Devolução a ONG: ${dog.nome}`,
      metadata: { dog_id: input.dogId },
    });

    return occurrenceId;
  }

  async transferTutor(actor: Doc<"users">, input: TransferTutorInput): Promise<Id<"occurrences">> {
    const dog = await this.getDog(input.dogId);
    if (!dog) {
      throw new Error("Cão não encontrado para transferência");
    }
    const newPerson = await this.getPerson(input.newPersonId);
    if (!newPerson) {
      throw new Error("Pessoa não encontrada para transferência");
    }

    const occurredAt = input.data_ocorrencia ?? Date.now();
    const ctx = { db: this.writer() } as unknown as MutationCtx;
    const occurrenceId = await createOccurrenceWithHistory(ctx, actor, {
      dog,
      typeName: "Transferência de Tutor",
      descricao: input.descricao.trim(),
      data_ocorrencia: occurredAt,
      new_pessoa_id: input.newPersonId,
      photo_storage_ids: input.photo_storage_ids ?? [],
    });

    await recordAudit(ctx, {
      organizationId: this.organizationId,
      actorUserId: actor._id,
      action: "adoptions.transferTutor",
      entityType: "occurrence",
      entityId: occurrenceId,
      summary: `Transferencia de tutor: ${dog.nome} para ${newPerson.nome_completo}`,
      metadata: { dog_id: input.dogId, pessoa_id: input.newPersonId },
    });

    return occurrenceId;
  }
}
