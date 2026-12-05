import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { notFound, validationError } from "../errors";
import { Slug } from "../domain/valueObjects";
import { Organization } from "../domain/entities/Organization";
import { OrganizationValidator } from "../domain/validation/OrganizationValidator";
import { OrganizationRepository } from "../repositories/OrganizationRepository";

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
  return Slug.normalize(raw);
}

export function isValidSlug(slug: string): boolean {
  return !Slug.validate(slug);
}

export async function findOrganizationBySlug(
  ctx: OrganizationCtx,
  slug: string,
): Promise<Doc<"organizations"> | null> {
  const repo = new OrganizationRepository(ctx.db);
  return await repo.findDocBySlug(normalizeSlug(slug));
}

export async function findOrganizationByCnpj(
  ctx: OrganizationCtx,
  cnpj: string,
): Promise<Doc<"organizations"> | null> {
  const repo = new OrganizationRepository(ctx.db);
  return await repo.findDocByCnpj(cnpj);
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
 */
export function isOrganizationOperational(
  organization: Doc<"organizations">,
): boolean {
  return (organization.situacao ?? "ativa") === "ativa";
}

export async function insertOrganization(
  ctx: MutationCtx,
  input: NewOrganization,
): Promise<Id<"organizations">> {
  const org = Organization.create({
    nome: input.nome,
    cidade: input.cidade,
    slug: input.slug,
    cnpj: input.cnpj,
    email: input.email,
    telefone: input.telefone,
  });

  const repo = new OrganizationRepository(ctx.db);
  const service = new OrganizationValidator(repo, repo);
  return await service.save(org, input.criado_por);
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
  const repo = new OrganizationRepository(ctx.db);
  await repo.update(organizationId, patch, atualizadoPor);
}
