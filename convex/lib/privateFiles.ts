import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { notFound } from "../errors";

export type PrivateFileKind = Doc<"private_files">["kind"];

export function filePath(kind: "dog_photo" | "occurrence_photo" | "private_file", id: string) {
  return `/files?kind=${kind}&id=${encodeURIComponent(id)}`;
}

/** Metadados de autorização gravados junto com o vínculo do arquivo. */
export async function registerPrivateFile(
  ctx: Pick<MutationCtx, "db">,
  organizationId: Id<"organizations">,
  storageId: Id<"_storage">,
  kind: PrivateFileKind,
) {
  const existingOwner = await ctx.db.query("private_files")
    .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId)).first();
  if (existingOwner && existingOwner.organization_id !== organizationId) {
    // Um ID de arquivo recebido de outra ONG não pode ser anexado/republicado.
    throw notFound("Arquivo");
  }
  const existing = await findPrivateFile(ctx, organizationId, storageId, kind);
  return existing?._id ?? await ctx.db.insert("private_files", {
    organization_id: organizationId, storage_id: storageId, kind,
  });
}

async function findPrivateFile(
  ctx: Pick<QueryCtx, "db">,
  organizationId: Id<"organizations">,
  storageId: Id<"_storage">,
  kind: PrivateFileKind,
) {
  return await ctx.db.query("private_files")
    .withIndex("by_organization_storage_kind", (q) => q.eq("organization_id", organizationId)
    .eq("storage_id", storageId).eq("kind", kind)).first();
}

export async function privateFilePath(
  ctx: Pick<QueryCtx, "db">,
  organizationId: Id<"organizations">,
  storageId: Id<"_storage">,
  kind: PrivateFileKind,
): Promise<string | null> {
  const file = await findPrivateFile(ctx, organizationId, storageId, kind);
  // Registros legados sem metadados ficam fechados até o backfill.
  return file ? filePath("private_file", file._id) : null;
}
