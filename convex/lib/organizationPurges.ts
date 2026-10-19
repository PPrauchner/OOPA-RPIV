/**
 * Apagar tudo o que pertence a uma ONG, em lotes — o que os resets de seed
 * (`e2eSeed`, `demoSeed`) fazem sobre o seu recorte de slugs antes de recriar
 * o estado conhecido. Cada chamada apaga no máximo um lote, para caber no
 * limite de escrita de uma mutation; quem chama repete até não sobrar nada.
 */
import type { Doc, Id, TableNames } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const PURGE_BATCH = 200;

/**
 * As tabelas que pertencem a uma ONG — derivado do schema, não listado à mão.
 * Pela chave, e não pelo tipo dela: um `organization_id` opcional também
 * entra, e a tabela nova sem entrada em `PURGES` quebra o typecheck.
 */
type OrganizationScopedTable = {
  [Table in TableNames]: "organization_id" extends keyof Doc<Table> ? Table : never;
}[TableNames];

type Purge = (ctx: MutationCtx, organizationId: Id<"organizations">) => Promise<number>;

async function deleteRows<Table extends TableNames>(
  ctx: MutationCtx,
  table: Table,
  rows: Doc<Table>[],
): Promise<number> {
  for (const row of rows) {
    await ctx.db.delete(table, row._id);
  }
  return rows.length;
}

/**
 * Um apagador por tabela de ONG. O `Record` sobre o tipo derivado é o que
 * obriga quem criar tabela nova com `organization_id` a vir aqui: sem a
 * entrada, o typecheck falha, em vez de o reset deixar resíduo calado.
 */
const PURGES: Record<OrganizationScopedTable, Purge> = {
  memberships: async (ctx, id) =>
    deleteRows(
      ctx,
      "memberships",
      await ctx.db
        .query("memberships")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  user_invites: async (ctx, id) =>
    deleteRows(
      ctx,
      "user_invites",
      await ctx.db
        .query("user_invites")
        .withIndex("by_organization_and_email", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  permission_templates: async (ctx, id) =>
    deleteRows(
      ctx,
      "permission_templates",
      await ctx.db
        .query("permission_templates")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  dogs: async (ctx, id) =>
    deleteRows(
      ctx,
      "dogs",
      await ctx.db
        .query("dogs")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  dog_photos: async (ctx, id) =>
    deleteRows(
      ctx,
      "dog_photos",
      await ctx.db
        .query("dog_photos")
        .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  people: async (ctx, id) =>
    deleteRows(
      ctx,
      "people",
      await ctx.db
        .query("people")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  bairros: async (ctx, id) =>
    deleteRows(
      ctx,
      "bairros",
      await ctx.db
        .query("bairros")
        .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  occurrence_types: async (ctx, id) =>
    deleteRows(
      ctx,
      "occurrence_types",
      await ctx.db
        .query("occurrence_types")
        .withIndex("by_organization_and_nome", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  occurrences: async (ctx, id) =>
    deleteRows(
      ctx,
      "occurrences",
      await ctx.db
        .query("occurrences")
        .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  occurrence_photos: async (ctx, id) =>
    deleteRows(
      ctx,
      "occurrence_photos",
      await ctx.db
        .query("occurrence_photos")
        .withIndex("by_organization_and_occurrence", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  private_files: async (ctx, id) =>
    deleteRows(
      ctx,
      "private_files",
      await ctx.db
        .query("private_files")
        .withIndex("by_organization_storage_kind", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  person_dog_history: async (ctx, id) =>
    deleteRows(
      ctx,
      "person_dog_history",
      await ctx.db
        .query("person_dog_history")
        .withIndex("by_organization_and_dog", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  notifications: async (ctx, id) =>
    deleteRows(
      ctx,
      "notifications",
      await ctx.db
        .query("notifications")
        .withIndex("by_organization_and_user_unread", (q) =>
          q.eq("organization_id", id),
        )
        .take(PURGE_BATCH),
    ),
  audit_logs: async (ctx, id) =>
    deleteRows(
      ctx,
      "audit_logs",
      await ctx.db
        .query("audit_logs")
        .withIndex("by_organization_and_created_at", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  public_reports: async (ctx, id) =>
    deleteRows(
      ctx,
      "public_reports",
      await ctx.db
        .query("public_reports")
        .withIndex("by_organization_and_status", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  rescue_requests: async (ctx, id) =>
    deleteRows(
      ctx,
      "rescue_requests",
      await ctx.db
        .query("rescue_requests")
        .withIndex("by_organization_and_status", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  castration_requests: async (ctx, id) =>
    deleteRows(
      ctx,
      "castration_requests",
      await ctx.db
        .query("castration_requests")
        .withIndex("by_organization_and_status", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  organization_settings: async (ctx, id) =>
    deleteRows(
      ctx,
      "organization_settings",
      await ctx.db
        .query("organization_settings")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  services: async (ctx, id) =>
    deleteRows(
      ctx,
      "services",
      await ctx.db
        .query("services")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  supplies: async (ctx, id) =>
    deleteRows(
      ctx,
      "supplies",
      await ctx.db
        .query("supplies")
        .withIndex("by_organization", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  service_appointments: async (ctx, id) =>
    deleteRows(
      ctx,
      "service_appointments",
      await ctx.db
        .query("service_appointments")
        .withIndex("by_organization_and_date", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  medical_records: async (ctx, id) =>
    deleteRows(
      ctx,
      "medical_records",
      await ctx.db
        .query("medical_records")
        .withIndex("by_organization_and_date", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
  adoption_followups: async (ctx, id) =>
    deleteRows(
      ctx,
      "adoption_followups",
      await ctx.db
        .query("adoption_followups")
        .withIndex("by_organization_and_due", (q) => q.eq("organization_id", id))
        .take(PURGE_BATCH),
    ),
};

/**
 * Apaga um lote do que pertence à ONG. Devolve `true` se apagou alguma coisa:
 * pode haver mais, e quem chama roda de novo numa transação nova.
 */
export async function purgeOrganizationBatch(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
): Promise<boolean> {
  for (const purge of Object.values(PURGES)) {
    if ((await purge(ctx, organizationId)) > 0) {
      return true;
    }
  }
  return false;
}
