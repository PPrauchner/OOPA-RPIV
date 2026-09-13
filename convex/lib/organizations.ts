import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { conflict, validationError } from "../errors";

type OrganizationCtx = QueryCtx | MutationCtx;

export type NewOrganization = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  criado_por?: Id<"users">;
};

/**
 * O slug e o que aparece na rota publica da ONG (`/o/{slug}/denuncia`), entao
 * so aceita minusculas, digitos e hifen — e nunca muda depois de divulgado.
 */
export function normalizeSlug(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug);
}

export async function findOrganizationBySlug(
  ctx: OrganizationCtx,
  slug: string,
): Promise<Doc<"organizations"> | null> {
  return await ctx.db
    .query("organizations")
    .withIndex("by_slug", (q) => q.eq("slug", normalizeSlug(slug)))
    .unique();
}

export async function insertOrganization(
  ctx: MutationCtx,
  input: NewOrganization,
): Promise<Id<"organizations">> {
  const slug = normalizeSlug(input.slug);
  if (!isValidSlug(slug)) {
    throw validationError(
      "Slug inválido: use de 3 a 40 caracteres entre letras minúsculas, dígitos e hífen.",
    );
  }

  const existing = await findOrganizationBySlug(ctx, slug);
  if (existing) {
    throw conflict("Já existe uma ONG com este slug.");
  }

  return await ctx.db.insert("organizations", {
    nome: input.nome.trim(),
    cidade: input.cidade.trim(),
    slug,
    cnpj: input.cnpj,
    email: input.email,
    telefone: input.telefone,
    situacao: "ativa",
    criado_em: Date.now(),
    criado_por: input.criado_por,
  });
}

/**
 * O que uma ONG ja criada pode mudar. `slug` fica de fora de proposito: o
 * compilador recusa a tentativa antes de qualquer checagem em runtime.
 */
export type OrganizationPatch = {
  nome?: string;
  cidade?: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  situacao?: Doc<"organizations">["situacao"];
};

export async function patchOrganization(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  patch: OrganizationPatch,
  atualizadoPor?: Id<"users">,
): Promise<void> {
  if ("slug" in patch) {
    throw validationError("O slug da ONG não pode ser alterado.");
  }

  await ctx.db.patch(organizationId, {
    ...patch,
    atualizado_em: Date.now(),
    atualizado_por: atualizadoPor,
  });
}
