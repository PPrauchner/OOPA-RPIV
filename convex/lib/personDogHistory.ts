import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { PersonDogLinkRepository } from "../repositories/PersonDogLinkRepository";
import { validationError } from "../errors";

export async function getVigenteHistory(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
  dogId: Id<"dogs">,
): Promise<Doc<"person_dog_history"> | null> {
  const repo = PersonDogLinkRepository.fromContext(ctx, organizationId);
  const vigente = await repo.getVigente(dogId);
  return vigente ? vigente.document : null;
}

export async function closeVigenteHistory(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
  dogId: Id<"dogs">,
  args: {
    fim: number;
    tipo_fim: string;
    occurrence_id_fim?: Id<"occurrences">;
  },
): Promise<void> {
  const repo = PersonDogLinkRepository.fromContext(ctx, organizationId);
  await repo.closeVigente(dogId, args);
}

export async function openHistory(
  ctx: Pick<MutationCtx, "db">,
  args: {
    organization_id: Id<"organizations">;
    dog_id: Id<"dogs">;
    pessoa_id: Id<"people">;
    inicio: number;
    tipo_inicio: string;
    occurrence_id_inicio?: Id<"occurrences">;
  },
): Promise<Id<"person_dog_history">> {
  const repo = PersonDogLinkRepository.fromContext(ctx, args.organization_id);
  return await repo.openLink(args);
}

export async function syncDogPersonFromHistory(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
  dogId: Id<"dogs">,
): Promise<void> {
  const repo = PersonDogLinkRepository.fromContext(ctx, organizationId);
  const vigente = await repo.getVigente(dogId);
  await ctx.db.patch(dogId, {
    pessoa_atual_id: vigente?.link.pessoaId,
  });
}

export async function applyHistoryForOccurrence(
  ctx: Pick<MutationCtx, "db">,
  args: {
    dog: Doc<"dogs">;
    occurrenceId: Id<"occurrences">;
    typeName: string;
    occurredAt: number;
    newPessoaId?: Id<"people">;
  },
): Promise<void> {
  const { dog, occurrenceId, typeName, occurredAt, newPessoaId } = args;
  const organizationId = dog.organization_id;

  switch (typeName) {
    case "Adoção": {
      if (!newPessoaId) {
        throw validationError("Adoção exige pessoa de destino.");
      }
      await closeVigenteHistory(ctx, organizationId, dog._id, {
        fim: occurredAt,
        tipo_fim: typeName,
        occurrence_id_fim: occurrenceId,
      });
      await openHistory(ctx, {
        organization_id: organizationId,
        dog_id: dog._id,
        pessoa_id: newPessoaId,
        inicio: occurredAt,
        tipo_inicio: typeName,
        occurrence_id_inicio: occurrenceId,
      });
      await ctx.db.patch(dog._id, {
        pessoa_atual_id: newPessoaId,
        status_atual: "adotado",
      });
      return;
    }
    case "Transferência de Tutor": {
      if (!newPessoaId) {
        throw validationError("Transferência exige pessoa de destino.");
      }
      await closeVigenteHistory(ctx, organizationId, dog._id, {
        fim: occurredAt,
        tipo_fim: typeName,
        occurrence_id_fim: occurrenceId,
      });
      await openHistory(ctx, {
        organization_id: organizationId,
        dog_id: dog._id,
        pessoa_id: newPessoaId,
        inicio: occurredAt,
        tipo_inicio: typeName,
        occurrence_id_inicio: occurrenceId,
      });
      await ctx.db.patch(dog._id, {
        pessoa_atual_id: newPessoaId,
      });
      return;
    }
    case "Devolução a ONG": {
      await closeVigenteHistory(ctx, organizationId, dog._id, {
        fim: occurredAt,
        tipo_fim: typeName,
        occurrence_id_fim: occurrenceId,
      });
      await ctx.db.patch(dog._id, {
        pessoa_atual_id: undefined,
        status_atual: "na_ong",
      });
      return;
    }
    case "Abandono Suspeito": {
      await closeVigenteHistory(ctx, organizationId, dog._id, {
        fim: occurredAt,
        tipo_fim: typeName,
        occurrence_id_fim: occurrenceId,
      });
      await ctx.db.patch(dog._id, {
        pessoa_atual_id: undefined,
      });
      return;
    }
    case "Óbito": {
      await closeVigenteHistory(ctx, organizationId, dog._id, {
        fim: occurredAt,
        tipo_fim: typeName,
        occurrence_id_fim: occurrenceId,
      });
      await ctx.db.patch(dog._id, {
        pessoa_atual_id: undefined,
        status_atual: "falecido",
      });
      return;
    }
    case "Fuga Confirmada": {
      await ctx.db.patch(dog._id, {
        status_atual: "desaparecido",
      });
      return;
    }
    default:
      return;
  }
}
