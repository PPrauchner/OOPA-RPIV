import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isValidCnpj, normalizeCnpj } from "../domainValidators";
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

export async function findOrganizationByCnpj(
  ctx: OrganizationCtx,
  cnpj: string,
): Promise<Doc<"organizations"> | null> {
  const normalized = normalizeCnpj(cnpj);
  if (!normalized) {
    return null;
  }
  return await ctx.db
    .query("organizations")
    .withIndex("by_cnpj", (q) => q.eq("cnpj", normalized))
    .unique();
}

/**
 * A ONG do canal publico. A rota de denuncia ainda e `/denuncia`, sem o slug
 * que o ADR 0001 preve (`/o/{slug}/denuncia`), entao a regra interina e: a
 * unica ONG ativa da base. Havendo mais de uma, o canal publico nao tem como
 * decidir e recusa — que e exatamente o sinal de que a rota por slug precisa
 * existir.
 *
 * Por isso ativar uma segunda ONG e **bloqueio de deploy**, nao pendencia: a
 * rota por slug tem de entrar no mesmo PR. Ver
 * `docs/sistema/deploy-checklist.md`.
 */
export async function resolvePublicOrganization(
  ctx: OrganizationCtx,
): Promise<Doc<"organizations">> {
  const ativas = await ctx.db
    .query("organizations")
    .withIndex("by_situacao", (q) => q.eq("situacao", "ativa"))
    .take(2);

  if (ativas.length !== 1) {
    throw validationError(
      "O canal público de denúncias precisa da ONG na rota para saber a quem a denúncia se destina.",
    );
  }

  return ativas[0];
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

  let normalizedCnpj: string | undefined;
  if (input.cnpj && input.cnpj.trim() !== "") {
    normalizedCnpj = normalizeCnpj(input.cnpj);
    if (!isValidCnpj(normalizedCnpj)) {
      throw validationError("CNPJ inválido.");
    }
    const existingCnpj = await findOrganizationByCnpj(ctx, normalizedCnpj);
    if (existingCnpj) {
      throw conflict("Já existe uma ONG com este CNPJ.");
    }
  }

  return await ctx.db.insert("organizations", {
    nome: input.nome.trim(),
    cidade: input.cidade.trim(),
    slug,
    cnpj: normalizedCnpj,
    email: input.email?.trim() || undefined,
    telefone: input.telefone?.trim() || undefined,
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
