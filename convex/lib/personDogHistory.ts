import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { DogWriter } from "../domain/repositories/DogWriter";
import { OccurrenceEffectOnDog } from "../domain/services/OccurrenceEffectOnDog";
import { DogValidator } from "../domain/validation/DogValidator";
import { validationError } from "../errors";
import { DogRepository } from "../repositories/DogRepository";
import { PersonDogLinkRepository } from "../repositories/PersonDogLinkRepository";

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
