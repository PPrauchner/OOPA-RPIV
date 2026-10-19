import { v } from "convex/values";

import { orgMutation } from "./lib/orgFunctions";
import { getCurrentUser, requireAnyPermission } from "./lib/auth";
// eslint-disable-next-line no-restricted-imports -- resolve arquivos autenticados fora de orgQuery para validar a ONG explicitamente
import { httpAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { canReadOccurrenceCategory } from "./lib/occurrences";
import { hasPermission } from "./permissions";
import { wrapOrgDatabaseReader } from "./lib/rowLevelSecurity";

/** A identidade vem do JWT da requisição HTTP, nunca de parâmetros do link. */
export const resolveFile = internalQuery({
  args: { kind: v.string(), id: v.string() },
  returns: v.union(v.id("_storage"), v.null()),
  handler: async (ctx, { kind, id }) => {
    // Falhas de autenticação também não revelam se o arquivo existe.
    const user = await getCurrentUser(ctx).catch(() => null);
    if (!user?.membership || !user.organization) return null;
    const db = wrapOrgDatabaseReader(user.membership.organization_id, ctx.db);
    if (kind === "dog_photo") {
      if (!hasPermission(user.permissions, "dogs.read")) return null;
      const photoId = db.normalizeId("dog_photos", id);
      const photo = photoId ? await db.get("dog_photos", photoId) : null;
      return photo?.storage_id ?? null;
    }
    if (kind === "occurrence_photo") {
      const photoId = db.normalizeId("occurrence_photos", id);
      const photo = photoId ? await db.get("occurrence_photos", photoId) : null;
      if (!photo?.occurrence_type_id) return null;
      const type = await db.get("occurrence_types", photo.occurrence_type_id);
      return type && canReadOccurrenceCategory(user.permissions, type.categoria)
        ? photo.storage_id : null;
    }
    if (kind === "private_file") {
      const fileId = db.normalizeId("private_files", id);
      const file = fileId ? await db.get("private_files", fileId) : null;
      if (!file) return null;
      const permitted = file.kind === "dog_profile"
        ? hasPermission(user.permissions, "dogs.read")
        : file.kind === "adoption_document"
          ? canReadOccurrenceCategory(user.permissions, "adocao")
          : file.kind === "appointment_document"
            ? hasPermission(user.permissions, "appointments.read") || hasPermission(user.permissions, "reports.read")
          : file.kind === "public_report_photo"
            ? hasPermission(user.permissions, "public_reports.triage")
            : file.kind === "rescue_photo"
              ? hasPermission(user.permissions, "rescues.read")
              : hasPermission(user.permissions, "appointments.read");
      return permitted ? file.storage_id : null;
    }
    return null;
  },
});

const fileHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

function missingFile() {
  return new Response("Arquivo não encontrado.", {
    status: 404,
    headers: { ...fileHeaders, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export const serveFile = httpAction(async (ctx, request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: fileHeaders });
  const params = new URL(request.url).searchParams;
  const storageId = await ctx.runQuery(internal.storage.resolveFile, {
    kind: params.get("kind") ?? "", id: params.get("id") ?? "",
  });
  if (!storageId) return missingFile();
  const blob = await ctx.storage.get(storageId);
  if (!blob) return missingFile();
  return new Response(blob, {
    headers: { ...fileHeaders, "Content-Type": blob.type || "application/octet-stream" },
  });
});

/**
 * URL assinada para upload de fotos via Convex File Storage.
 */
export const createSignedUploadUrl = orgMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const actor = ctx.user;
    requireAnyPermission(actor, [
      "dogs.create",
      "dogs.edit",
      "people.create",
      "people.edit",
      "occurrences.create_rotina",
      "occurrences.create_clinica",
      "occurrences.create_risco",
      "occurrences.create_legal",
      "occurrences.create_adocao",
      "occurrences.create_outro",
      "rescues.create",
      "organization.manage",
      "appointments.create",
    ]);
    return await ctx.storage.generateUploadUrl();
  },
});
