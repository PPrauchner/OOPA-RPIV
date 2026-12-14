import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { OccurrenceEffectOnDog } from "../domain/services/OccurrenceEffectOnDog";
import type { DogWriter } from "../domain/repositories/DogWriter";
import { DogValidator } from "../domain/validation/DogValidator";
import { DogRepository } from "../repositories/DogRepository";
import { validationError } from "../errors";

export async function getVigenteHistory(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
  dogId: Id<"dogs">,
): Promise<Doc<"person_dog_history"> | null> {
  const entries = await ctx.db
    .query("person_dog_history")
    .withIndex("by_organization_and_dog", (q) =>
      q.eq("organization_id", organizationId).eq("dog_id", dogId),
    )
    .collect();

  const vigentes = entries.filter((entry) => entry.fim === undefined);
  if (vigentes.length > 1) {
    throw validationError("Mais de um histórico vigente para o mesmo cão.");
  }

  return vigentes[0] ?? null;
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
  const vigente = await getVigenteHistory(ctx, organizationId, dogId);
  if (!vigente) {
    return;
  }

  await ctx.db.patch(vigente._id, {
    fim: args.fim,
    tipo_fim: args.tipo_fim,
    occurrence_id_fim: args.occurrence_id_fim,
  });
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
  const vigente = await getVigenteHistory(ctx, args.organization_id, args.dog_id);
  if (vigente) {
    throw validationError("Já existe histórico vigente para este cão.");
  }

  return await ctx.db.insert("person_dog_history", {
    organization_id: args.organization_id,
    dog_id: args.dog_id,
    pessoa_id: args.pessoa_id,
    inicio: args.inicio,
    tipo_inicio: args.tipo_inicio,
    occurrence_id_inicio: args.occurrence_id_inicio,
  });
}

export async function syncDogPersonFromHistory(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
  dogId: Id<"dogs">,
): Promise<void> {
  const vigente = await getVigenteHistory(ctx, organizationId, dogId);
  await ctx.db.patch(dogId, {
    pessoa_atual_id: vigente?.pessoa_id,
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

  const repo = DogRepository.fromContext(ctx, organizationId);
  const writer: DogWriter = new DogValidator(repo, repo);

  const dogAggregate = await repo.findById(dog._id);
  if (!dogAggregate) {
    throw validationError("Cão não encontrado.");
  }

  const effectService = new OccurrenceEffectOnDog();
  const hadEffect = effectService.apply(
    dogAggregate,
    {
      id: occurrenceId,
      _id: occurrenceId,
      data_ocorrencia: occurredAt,
      pessoa_id: newPessoaId,
      new_pessoa_id: newPessoaId,
    },
    typeName,
  );

  if (hadEffect) {
    await writer.updateStatus(dogAggregate);
  }
}
