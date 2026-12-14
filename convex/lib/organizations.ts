import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { Organization } from "../domain/entities/Organization";
import type { OrganizationWriter } from "../domain/repositories/OrganizationWriter";
import { OrganizationValidator } from "../domain/validation/OrganizationValidator";
import { Slug } from "../domain/valueObjects";
import { notFound, validationError } from "../errors";
import { BairroRepository } from "../repositories/BairroRepository";
import { OrganizationRepository, type OrganizationPatch } from "../repositories/OrganizationRepository";

// Funções de infraestrutura que outros domínios (portal público, sessão,
// seeds, testes) já usam. Desde a fatia 0 (#148) elas só delegam ao
// `OrganizationRepository` e à cadeia `OrganizationValidator`, para que a
// tabela `organizations` tenha um único ponto de leitura e escrita.

type OrganizationCtx = QueryCtx | MutationCtx;

export type { OrganizationPatch };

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
  return await new OrganizationRepository(ctx.db).findDocumentBySlug(slug);
}

export async function findOrganizationByCnpj(
  ctx: OrganizationCtx,
  cnpj: string,
): Promise<Doc<"organizations"> | null> {
  return await new OrganizationRepository(ctx.db).findDocumentByCnpj(cnpj);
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
 *
 * Pergunta à entidade. É seguro reidratar aqui porque `fromDocument` não
 * revalida (regra 4 do PRD #147): uma linha legada com slug fora da regra
 * atual não derruba a sessão dos membros.
 */
export function isOrganizationOperational(organization: Doc<"organizations">): boolean {
  return Organization.fromDocument(organization).isOperational();
}

/**
 * Cadastra uma ONG passando pela mesma cadeia da plataforma: entidade
 * (presença e formato) → validator (slug e CNPJ únicos) → repository.
 */
export async function insertOrganization(
  ctx: MutationCtx,
  input: NewOrganization,
): Promise<Id<"organizations">> {
  const repository = new OrganizationRepository(ctx.db);
  const writer: OrganizationWriter = new OrganizationValidator(
    repository,
    new BairroRepository(ctx.db),
    repository,
  );
  return await writer.save(Organization.create(input), input.criado_por);
}

export async function patchOrganization(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  patch: OrganizationPatch,
  atualizadoPor?: Id<"users">,
): Promise<void> {
  await new OrganizationRepository(ctx.db).patchFields(organizationId, patch, atualizadoPor);
}
