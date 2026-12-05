import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { hasPermission } from "../permissions";

export type PersonAlertLevel = "none" | "yellow" | "red";

export type PersonAlertSummary = {
  level: PersonAlertLevel;
  altaCount: number;
  mediaCount: number;
};

export type PersonInput = {
  nome_completo: string;
  cpf?: string;
  rg?: string;
  telefone?: string;
  email?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro_id?: Id<"bairros">;
  data_nascimento?: number;
  data_cadastro_cadunico?: number;
  observacoes?: string;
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
  const attributable = occurrences.filter(
    (occurrence) => occurrence.atribuivel_a_pessoa,
  );
  const altaCount = attributable.filter(
    (occurrence) => occurrence.gravidade === "alta",
  ).length;
  const mediaCount = attributable.filter(
    (occurrence) => occurrence.gravidade === "media",
  ).length;

  let level: PersonAlertLevel = "none";
  if (altaCount > 0) {
    level = "red";
  } else if (mediaCount > 0) {
    level = "yellow";
  }

  return { level, altaCount, mediaCount };
}

export async function computePersonAlert(
  ctx: QueryCtx,
  organizationId: Id<"organizations">,
  pessoaId: Id<"people">,
): Promise<PersonAlertSummary> {
  const occurrences = await getAttributableOccurrences(ctx, organizationId, pessoaId);
  return computePersonAlertFromOccurrences(occurrences);
}


