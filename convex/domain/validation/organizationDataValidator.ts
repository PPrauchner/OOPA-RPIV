import type { Id } from "../../_generated/dataModel";
import { ValidationException } from "../../errors";
import type { Bairro } from "../entities/Bairro";
import type { BairroLookup } from "../services/BairroLookup";
import type { OrganizationLookup } from "../services/OrganizationService";
import type { Cnpj } from "../valueObjects/Cnpj";
import type { Slug } from "../valueObjects/Slug";
import { DataValidator } from "./DataValidator";

/**
 * O que as regras de contexto da ONG conferem. Presença e formato já foram
 * garantidos pela entidade: aqui só entra o que depende do banco.
 */
export type OrganizationRulesInput = {
  slug?: Slug;
  cnpj?: Cnpj;
  bairro?: Bairro;
  /** Na edição, a própria ONG não conta como duplicata. */
  ownId?: Id<"organizations">;
};

export type OrganizationRulesContext = OrganizationRulesInput & {
  organizations: OrganizationLookup;
  bairros?: BairroLookup;
};

/** Elo sem estado: o slug é único na plataforma. */
export class OrganizationUniqueSlugDataValidator extends DataValidator<OrganizationRulesContext> {
  protected async handle(data: OrganizationRulesContext): Promise<void> {
    if (!data.slug) {
      return;
    }
    const existingId = await data.organizations.findIdBySlug(data.slug);
    if (existingId && existingId !== data.ownId) {
      throw new ValidationException({
        field: "slug",
        code: "SLUG_DUPLICADO",
        message: "Já existe uma ONG com este slug.",
      });
    }
  }
}

/** Elo sem estado: o CNPJ, quando informado, é único na plataforma. */
export class OrganizationUniqueCnpjDataValidator extends DataValidator<OrganizationRulesContext> {
  protected async handle(data: OrganizationRulesContext): Promise<void> {
    if (!data.cnpj) {
      return;
    }
    const existingId = await data.organizations.findIdByCnpj(data.cnpj);
    if (existingId && existingId !== data.ownId) {
      throw new ValidationException({
        field: "cnpj",
        code: "CNPJ_DUPLICADO",
        message: "Já existe uma ONG com este CNPJ.",
      });
    }
  }
}

/** Elo sem estado: o bairro informado existe e está ativo. */
export class OrganizationActiveBairroDataValidator extends DataValidator<OrganizationRulesContext> {
  protected async handle(data: OrganizationRulesContext): Promise<void> {
    if (!data.bairro) {
      return;
    }
    const isActiveInDb =
      data.bairro.id && data.bairros ? await data.bairros.isActive(data.bairro.id) : true;
    if (!data.bairro.ativo || !isActiveInDb) {
      throw new ValidationException({
        field: "bairro",
        code: "BAIRRO_INATIVO",
        message: "Bairro inválido ou inativo.",
      });
    }
  }
}

function buildOrganizationRulesChain(includeBairro: boolean): DataValidator<OrganizationRulesContext> {
  const first = new OrganizationUniqueSlugDataValidator();
  const last = first.setNext(new OrganizationUniqueCnpjDataValidator());
  if (includeBairro) {
    last.setNext(new OrganizationActiveBairroDataValidator());
  }
  return first;
}

/**
 * Cadeias Singleton sem estado: não guardam `ctx.db` nem `Lookup` em campo de
 * instância, por isso podem ser reutilizadas entre todas as requisições.
 */
export const ORGANIZATION_RULES_CHAIN: DataValidator<OrganizationRulesContext> =
  buildOrganizationRulesChain(false);

export const ORGANIZATION_PROFILE_RULES_CHAIN: DataValidator<OrganizationRulesContext> =
  buildOrganizationRulesChain(true);

export function organizationDataValidator(withBairro = false): DataValidator<OrganizationRulesContext> {
  return withBairro ? ORGANIZATION_PROFILE_RULES_CHAIN : ORGANIZATION_RULES_CHAIN;
}
