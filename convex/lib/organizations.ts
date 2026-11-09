import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { Organization } from "../domain/entities/Organization";
import { Cnpj } from "../domain/valueObjects/Cnpj";
import { Slug } from "../domain/valueObjects/Slug";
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
 * O slug e o que aparece na rota publica da ONG (`/o/{slug}/denuncia`). A regra
 * mora no objeto de valor `Slug`; estes dois atalhos so delegam a ele.
 */
export function normalizeSlug(raw: string): string {
  return Slug.normalize(raw);
}

export function isValidSlug(slug: string): boolean {
  return Slug.validate(slug) === null;
}

export async function findOrganizationBySlug(
  ctx: Pick<QueryCtx, "db">,
  slug: string,
): Promise<Doc<"organizations"> | null> {
  return await ctx.db
    .query("organizations")
    .withIndex("by_slug", (q) => q.eq("slug", normalizeSlug(slug)))
    .unique();
}

export async function findOrganizationByCnpj(
  ctx: Pick<QueryCtx, "db">,
  cnpj: string,
): Promise<Doc<"organizations"> | null> {
  const normalized = Cnpj.normalize(cnpj);
  if (!normalized) {
    return null;
  }
  return await ctx.db
    .query("organizations")
    .withIndex("by_cnpj", (q) => q.eq("cnpj", normalized))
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
  return Organization.fromDocument(organization).isOperational();
}

export async function insertOrganization(
  ctx: MutationCtx,
  input: NewOrganization,
): Promise<Id<"organizations">> {
  // Formato de slug e CNPJ: a entidade nao existe invalida.
  const organization = Organization.create(input);

  // Unicidade: guarda de integridade para todo chamador (seeds, testes e o
  // console da plataforma, que ja passou por `organizationDataValidator`).
  if (await findOrganizationBySlug(ctx, organization.slug.value)) {
    throw conflict("Já existe uma ONG com este slug.");
  }
  if (organization.cnpj && (await findOrganizationByCnpj(ctx, organization.cnpj.value))) {
    throw conflict("Já existe uma ONG com este CNPJ.");
  }

  return await ctx.db.insert("organizations", {
    ...organization.toDocument(),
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
