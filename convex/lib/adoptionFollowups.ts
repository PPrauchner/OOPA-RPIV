import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { AdoptionFollowup, addCalendarMonths as entityAddCalendarMonths } from "../domain/entities/AdoptionFollowup";
import { AdoptionFollowupRepository } from "../repositories/AdoptionFollowupRepository";

/**
 * Adds calendar months instead of a fixed number of milliseconds. This keeps
 * the follow-up on the expected day and clamps dates such as January 31 to the
 * last valid day of the target month.
 */
export function addCalendarMonths(timestamp: number, months: number): number {
  return entityAddCalendarMonths(timestamp, months);
}

export async function createInitialAdoptionFollowup(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    dogId: Id<"dogs">;
    pessoaId: Id<"people">;
    occurrenceIdAdocao: Id<"occurrences">;
    dataAdocao: number;
    actorId: Id<"users">;
  },
): Promise<Id<"adoption_followups">> {
  const repo = AdoptionFollowupRepository.fromContext(ctx, args.organizationId);
  const followup = AdoptionFollowup.createInitial({
    dog_id: args.dogId,
    pessoa_id: args.pessoaId,
    occurrence_id_adocao: args.occurrenceIdAdocao,
    data_adocao: args.dataAdocao,
  });
  return await repo.save(args.organizationId, followup, args.actorId);
}
