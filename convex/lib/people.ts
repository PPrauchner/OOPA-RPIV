import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { Person } from "../domain/person/person";
import { hasPermission } from "../permissions";

export type PersonAlertLevel = "none" | "yellow" | "red";

export type PersonAlertSummary = {
  level: PersonAlertLevel;
  altaCount: number;
  mediaCount: number;
};

export function canReadSensitivePersonData(permissions: readonly string[]): boolean {
  return hasPermission(permissions, "people.read_sensitive");
}

export function filterPersonSnapshotForViewer(
  snapshot: Doc<"occurrences">["pessoa_snapshot"],
  permissions: readonly string[],
): Doc<"occurrences">["pessoa_snapshot"] {
  if (!snapshot) {
    return undefined;
  }

  if (canReadSensitivePersonData(permissions)) {
    return snapshot;
  }

  return {
    nome_completo: snapshot.nome_completo,
    bairro_id: snapshot.bairro_id,
    bairro_nome: snapshot.bairro_nome,
  };
}

export async function getAttributableOccurrences(
  ctx: QueryCtx,
  organizationId: Id<"organizations">,
  pessoaId: Id<"people">,
): Promise<Doc<"occurrences">[]> {
  const occurrences = await ctx.db
    .query("occurrences")
    .withIndex("by_organization_and_pessoa", (q) =>
      q.eq("organization_id", organizationId).eq("pessoa_id", pessoaId),
    )
    .collect();

  return occurrences.filter((occurrence) => occurrence.atribuivel_a_pessoa);
}

export function computePersonAlertFromOccurrences(
  occurrences: readonly Doc<"occurrences">[],
): PersonAlertSummary {
  return Person.alertLevel(
    occurrences
      .filter((occurrence) => occurrence.atribuivel_a_pessoa)
      .map((occurrence) => ({ gravidade: occurrence.gravidade })),
  );
}

export async function computePersonAlert(
  ctx: QueryCtx,
  organizationId: Id<"organizations">,
  pessoaId: Id<"people">,
): Promise<PersonAlertSummary> {
  const occurrences = await getAttributableOccurrences(ctx, organizationId, pessoaId);
  return computePersonAlertFromOccurrences(occurrences);
}
