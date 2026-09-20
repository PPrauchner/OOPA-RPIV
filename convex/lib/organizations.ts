import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { conflict, notFound, validationError } from "../errors";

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

/**
 * A ONG do canal publico (`/o/{slug}/denuncia`). Resolve a organizacao pelo
 * slug fornecido na rota publica e garante que ela exista e esteja ativa.
 */
export async function resolvePublicOrganization(
  ctx: OrganizationCtx,
  slug: string,
): Promise<Doc<"organizations">> {
  const normalized = normalizeSlug(slug);
  if (!isValidSlug(normalized)) {
    throw validationError("Slug de organização inválido.");
  }

  const organization = await findOrganizationBySlug(ctx, normalized);
  if (!organization || !isOrganizationOperational(organization)) {
    throw notFound("Organização");
  }

  return organization;
}

/**
 * Uma ONG suspensa continua existindo, com os dados preservados, mas não abre
 * sessão de trabalho: ninguém opera dentro dela enquanto durar a suspensão.
 * É por isso que a situação entra na resolução da ONG ativa
 * (`resolveActiveMembership`, em `lib/memberships.ts`) e não numa checagem de
 * permissão — permissão responde o que a pessoa pode fazer, e aqui o que está
 * fechado é a organização inteira.
 */
export function isOrganizationOperational(
  organization: Doc<"organizations">,
): boolean {
  return organization.situacao === "ativa";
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
  await ctx.db.patch(organizationId, {
    ...patch,
    atualizado_em: Date.now(),
    atualizado_por: atualizadoPor,
  });
}
