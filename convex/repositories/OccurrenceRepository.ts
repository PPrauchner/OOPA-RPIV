import type { Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/**
 * «repository» Ponto de acesso às ocorrências no banco de dados.
 */
export class OccurrenceRepository {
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
  ): OccurrenceRepository {
    return new OccurrenceRepository(context.db, organizationId);
  }

  /** Há ocorrência grave do animal a partir de `cutoff`? */
  async hasGraveOccurrenceSince(dogId: Id<"dogs">, cutoff: number): Promise<boolean> {
    const occurrences = await this.db
      .query("occurrences")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .collect();

    return occurrences.some(
      (occurrence) =>
        occurrence.gravidade === "alta" && occurrence.data_ocorrencia >= cutoff,
    );
  }
}
