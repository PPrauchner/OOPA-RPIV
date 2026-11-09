import type { Id } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { BrandColor } from "../../domain/valueObjects/BrandColor";
import { Cnpj } from "../../domain/valueObjects/Cnpj";
import { Email } from "../../domain/valueObjects/Email";
import { Slug } from "../../domain/valueObjects/Slug";
import { conflict, validationError } from "../../errors";
import { findOrganizationByCnpj, findOrganizationBySlug } from "../../lib/organizations";
import { chain, DataValidator } from "../DataValidator";

type Db = Pick<QueryCtx, "db">;

// ---------------------------------------------------------------------------
// Cadastro de ONG pelo console da plataforma (`platform.createOrganization`)
// ---------------------------------------------------------------------------

export type OrganizationCreationInput = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
};

export class NomeDaOrganizacaoDataValidator extends DataValidator<OrganizationCreationInput> {
  protected check(input: OrganizationCreationInput): void {
    if (input.nome.trim().length < 2) {
      throw validationError("Nome da organização deve ter no mínimo 2 caracteres.");
    }
  }
}

export class CidadeObrigatoriaDataValidator extends DataValidator<OrganizationCreationInput> {
  protected check(input: OrganizationCreationInput): void {
    if (!input.cidade.trim()) {
      throw validationError("Cidade é obrigatória.");
    }
  }
}

/** E-mail de contato, se informado. O formato é do objeto de valor `Email`. */
export class EmailDeContatoDataValidator extends DataValidator<OrganizationCreationInput> {
  protected check(input: OrganizationCreationInput): void {
    if (input.email?.trim()) {
      Email.create(input.email);
    }
  }
}

/** Formato do slug. A regra é do objeto de valor `Slug`. */
export class SlugDataValidator extends DataValidator<OrganizationCreationInput> {
  protected check(input: OrganizationCreationInput): void {
    Slug.create(input.slug);
  }
}

/** Formato do CNPJ, que é opcional no cadastro. A regra é do objeto de valor `Cnpj`. */
export class CnpjOpcionalDataValidator extends DataValidator<OrganizationCreationInput> {
  protected check(input: OrganizationCreationInput): void {
    if (input.cnpj?.trim()) {
      Cnpj.create(input.cnpj);
    }
  }
}

export class SlugUnicoDataValidator extends DataValidator<OrganizationCreationInput> {
  private readonly ctx: Db;

  constructor(ctx: Db) {
    super();
    this.ctx = ctx;
  }

  protected async check(input: OrganizationCreationInput): Promise<void> {
    if (await findOrganizationBySlug(this.ctx, Slug.normalize(input.slug))) {
      throw conflict("Já existe uma ONG com este slug.");
    }
  }
}

export class CnpjUnicoNaPlataformaDataValidator extends DataValidator<OrganizationCreationInput> {
  private readonly ctx: Db;

  constructor(ctx: Db) {
    super();
    this.ctx = ctx;
  }

  protected async check(input: OrganizationCreationInput): Promise<void> {
    if (input.cnpj?.trim() && (await findOrganizationByCnpj(this.ctx, input.cnpj))) {
      throw conflict("Já existe uma ONG com este CNPJ.");
    }
  }
}

/**
 * Cadeia do cadastro de ONG: nome → cidade → e-mail → slug → CNPJ → slug
 * único → CNPJ único. Presença primeiro, formato depois e, por último, as
 * regras que consultam o banco (slug e CNPJ são únicos em toda a plataforma).
 */
export function organizationDataValidator(ctx: Db): DataValidator<OrganizationCreationInput> {
  return chain<OrganizationCreationInput>(
    new NomeDaOrganizacaoDataValidator(),
    new CidadeObrigatoriaDataValidator(),
    new EmailDeContatoDataValidator(),
    new SlugDataValidator(),
    new CnpjOpcionalDataValidator(),
    new SlugUnicoDataValidator(ctx),
    new CnpjUnicoNaPlataformaDataValidator(ctx),
  );
}

// ---------------------------------------------------------------------------
// Ficha cadastral e marca da ONG ativa (`organization.update`)
// ---------------------------------------------------------------------------

export type OrganizationProfileValidationInput = {
  razao_social: string;
  cnpj: string;
  cor_marca?: string;
  cor_superficie?: string;
  bairro_id?: Id<"bairros">;
};

export class RazaoSocialObrigatoriaDataValidator extends DataValidator<OrganizationProfileValidationInput> {
  protected check(input: OrganizationProfileValidationInput): void {
    if (!input.razao_social.trim()) {
      throw validationError("Razão social obrigatória.");
    }
  }
}

/** CNPJ da ficha, obrigatório. A regra é do objeto de valor `Cnpj`. */
export class CnpjDataValidator extends DataValidator<OrganizationProfileValidationInput> {
  protected check(input: OrganizationProfileValidationInput): void {
    Cnpj.create(input.cnpj);
  }
}

/** Cor de marca, se informada. A regra é do objeto de valor `BrandColor`. */
export class CorDeMarcaDataValidator extends DataValidator<OrganizationProfileValidationInput> {
  protected check(input: OrganizationProfileValidationInput): void {
    if (input.cor_marca?.trim()) {
      BrandColor.create(input.cor_marca, "marca");
    }
  }
}

/** Cor da barra lateral, se informada; vazia, a casca segue a cor de marca. */
export class CorDaBarraLateralDataValidator extends DataValidator<OrganizationProfileValidationInput> {
  protected check(input: OrganizationProfileValidationInput): void {
    if (input.cor_superficie?.trim()) {
      BrandColor.create(input.cor_superficie, "superficie");
    }
  }
}

/** O bairro da ONG precisa existir e estar ativo. Lido pelo `ctx.db` escopado à ONG. */
export class BairroAtivoDataValidator extends DataValidator<OrganizationProfileValidationInput> {
  private readonly ctx: Db;

  constructor(ctx: Db) {
    super();
    this.ctx = ctx;
  }

  protected async check(input: OrganizationProfileValidationInput): Promise<void> {
    if (!input.bairro_id) {
      return;
    }
    const bairro = await this.ctx.db.get("bairros", input.bairro_id);
    if (!bairro?.ativo) {
      throw validationError("Bairro inválido ou inativo.");
    }
  }
}

/**
 * Cadeia da ficha da ONG: razão social → CNPJ → cor de marca → cor da barra
 * lateral → bairro ativo. A única regra que consulta o banco fica por último.
 */
export function organizationProfileDataValidator(
  ctx: Db,
): DataValidator<OrganizationProfileValidationInput> {
  return chain<OrganizationProfileValidationInput>(
    new RazaoSocialObrigatoriaDataValidator(),
    new CnpjDataValidator(),
    new CorDeMarcaDataValidator(),
    new CorDaBarraLateralDataValidator(),
    new BairroAtivoDataValidator(ctx),
  );
}
