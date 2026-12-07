import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { PersonSnapshot } from "../domain/entities/Occurrence";
import type { OccurrenceCategory } from "../domain/entities/OccurrenceType";
import { notFound, validationError } from "../errors";
import { hasAllPermissions, hasPermission, type Permission } from "../permissions";
import { readPersonSnapshot } from "../repositories/OccurrenceRepository";
import { OccurrenceTypeRepository } from "../repositories/OccurrenceTypeRepository";

// Gravidade e atribuição são regra da entidade; seguem exportadas daqui para os
// outros domínios (adoção) não mudarem.
export { defaultAtribuivelForCategory, resolveSeverity } from "../domain/entities/Occurrence";
export type { Severity } from "../domain/entities/Occurrence";
export type { OccurrenceCategory };

export const CREATE_PERMISSION_BY_CATEGORY: Record<OccurrenceCategory, Permission> = {
  rotina: "occurrences.create_rotina",
  clinica: "occurrences.create_clinica",
  risco: "occurrences.create_risco",
  legal: "occurrences.create_legal",
  adocao: "occurrences.create_adocao",
  outro: "occurrences.create_outro",
  // Sem permissão dedicada ainda: denúncias externas são criadas pela
  // triagem de `public_reports` (ver Fase 16 do backlog), não pelo fluxo
  // manual comum de ocorrência.
  denuncia_externa: "occurrences.create_outro",
};

export function canCreateOccurrenceCategory(
  permissions: readonly string[],
  category: OccurrenceCategory,
): boolean {
  return hasPermission(permissions, CREATE_PERMISSION_BY_CATEGORY[category]);
}

export function canReadOccurrenceCategory(
  permissions: readonly string[],
  category: OccurrenceCategory,
): boolean {
  switch (category) {
    case "rotina":
    case "clinica":
    case "outro":
    case "denuncia_externa":
      return hasPermission(permissions, "occurrences.read");
    case "risco":
    case "legal":
      return hasPermission(permissions, "occurrences.read_legal");
    case "adocao":
      return hasAllPermissions(permissions, ["dogs.read", "people.read"]);
  }
}

export function isSensitiveCategory(category: OccurrenceCategory): boolean {
  return category === "risco" || category === "legal";
}

export async function buildPersonSnapshot(
  ctx: Pick<QueryCtx, "db">,
  pessoaId: Id<"people">,
): Promise<PersonSnapshot> {
  const snapshot = await readPersonSnapshot(ctx.db, pessoaId);
  if (!snapshot) {
    throw validationError("Pessoa não encontrada para snapshot.");
  }
  return snapshot;
}

export async function getOccurrenceTypeByName(
  ctx: Pick<QueryCtx, "db">,
  organizationId: Id<"organizations">,
  nome: string,
): Promise<Doc<"occurrence_types"> | null> {
  return await new OccurrenceTypeRepository(ctx.db, organizationId).findDocumentByName(nome);
}

/**
 * Igual a `getOccurrenceTypeByName`, mas falha com uma mensagem acionavel.
 * Tipos de catalogo vem do seed; se o deploy nao reaplicou `seeds:seedAll`, a
 * feature que depende do tipo quebra e o erro precisa dizer o porque.
 */
export async function requireOccurrenceTypeByName(
  ctx: Pick<QueryCtx, "db">,
  organizationId: Id<"organizations">,
  nome: string,
): Promise<Doc<"occurrence_types">> {
  const type = await getOccurrenceTypeByName(ctx, organizationId, nome);
  if (!type) {
    throw notFound(
      `Tipo de ocorrência "${nome}" (rode os seeds do catálogo para criá-lo)`,
    );
  }
  return type;
}

export function categoryPermissionLabel(category: OccurrenceCategory): string {
  return CREATE_PERMISSION_BY_CATEGORY[category];
}
