import type { Id } from "../../_generated/dataModel";
import { conflict, validationError } from "../../errors";
import type { BairroLookup } from "../repositories/BairroLookup";
import type { OrganizationLookup } from "../repositories/OrganizationLookup";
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
  bairroId?: Id<"bairros">;
  /** Na edição, a própria ONG não conta como duplicata. */
  ownId?: Id<"organizations">;
};

/** Elo: o slug é único na plataforma. */
export class OrganizationUniqueSlugDataValidator extends DataValidator<OrganizationRulesInput> {
  private readonly organizations: OrganizationLookup;

  constructor(organizations: OrganizationLookup) {
    super();
    this.organizations = organizations;
  }

  protected async handle(data: OrganizationRulesInput): Promise<void> {
    if (!data.slug) {
      return;
    }
    const existingId = await this.organizations.findIdBySlug(data.slug);
    if (existingId && existingId !== data.ownId) {
      throw conflict("Já existe uma ONG com este slug.");
    }
  }
}

/** Elo: o CNPJ, quando informado, é único na plataforma. */
export class OrganizationUniqueCnpjDataValidator extends DataValidator<OrganizationRulesInput> {
  private readonly organizations: OrganizationLookup;

  constructor(organizations: OrganizationLookup) {
    super();
    this.organizations = organizations;
  }

  protected async handle(data: OrganizationRulesInput): Promise<void> {
    if (!data.cnpj) {
      return;
    }
    const existingId = await this.organizations.findIdByCnpj(data.cnpj);
    if (existingId && existingId !== data.ownId) {
      throw conflict("Já existe uma ONG com este CNPJ.");
    }
  }
}

/** Elo: o bairro informado existe e está ativo. */
export class OrganizationActiveBairroDataValidator extends DataValidator<OrganizationRulesInput> {
  private readonly bairros: BairroLookup;

  constructor(bairros: BairroLookup) {
    super();
    this.bairros = bairros;
  }

  protected async handle(data: OrganizationRulesInput): Promise<void> {
    if (!data.bairroId) {
      return;
    }
    if (!(await this.bairros.isActive(data.bairroId))) {
      throw validationError("Bairro inválido ou inativo.");
    }
  }
}

/**
 * Monta a cadeia de regras da ONG: slug único → CNPJ único → bairro ativo.
 * O elo de bairro só entra quando quem monta tem bairro para conferir (a ficha
 * da ONG tem; o cadastro na plataforma não).
 */
export function organizationDataValidator(
  organizations: OrganizationLookup,
  bairros?: BairroLookup,
): DataValidator<OrganizationRulesInput> {
  const first = new OrganizationUniqueSlugDataValidator(organizations);
  const last = first.setNext(new OrganizationUniqueCnpjDataValidator(organizations));
  if (bairros) {
    last.setNext(new OrganizationActiveBairroDataValidator(bairros));
  }
  return first;
}
