import type { Doc, Id } from "../../_generated/dataModel";
import type { DatabaseReader } from "../../_generated/server";
import { conflict, validationError } from "../../errors";
import { BrandColor, Cep, Cnpj, Email, Phone, Slug } from "../valueObjects";
import { DataValidator } from "./DataValidator";

export type OrganizationValidationPayload = {
  nome?: string;
  razao_social?: string;
  cidade?: string;
  slug?: string;
  cnpj?: string;
  telefone?: string;
  email?: string;
  endereco_cep?: string;
  bairro_id?: Id<"bairros">;
  cor_marca?: string;
  cor_superficie?: string;
};

export type DatabaseContext = {
  db: DatabaseReader;
};

export interface OrganizationRepositoryReader {
  findDocBySlug(slug: string): Promise<Doc<"organizations"> | null>;
  findDocByCnpj(cnpj: string): Promise<Doc<"organizations"> | null>;
  findBairroById(bairroId: Id<"bairros">): Promise<Doc<"bairros"> | null>;
}

export type OrganizationDataContext = DatabaseContext | OrganizationRepositoryReader;

function isRepositoryReader(
  ctx: OrganizationDataContext,
): ctx is OrganizationRepositoryReader {
  return "findDocBySlug" in ctx && typeof ctx.findDocBySlug === "function";
}

export type OrganizationValidationMode = "platform_create" | "settings_update";

/**
 * 1º Elo: Verificação de campos obrigatórios conforme o modo da operação.
 */
export class OrganizationRequiredFieldsDataValidator extends DataValidator<OrganizationValidationPayload> {
  private readonly mode: OrganizationValidationMode;

  constructor(mode: OrganizationValidationMode) {
    super();
    this.mode = mode;
  }

  protected handle(data: OrganizationValidationPayload): void {
    if (this.mode === "platform_create") {
      const nome = data.nome?.trim() ?? "";
      if (nome.length < 2) {
        throw validationError("Nome da organização deve ter no mínimo 2 caracteres.");
      }
      const cidade = data.cidade?.trim() ?? "";
      if (!cidade) {
        throw validationError("Cidade é obrigatória.");
      }
    } else if (this.mode === "settings_update") {
      const razaoSocial = data.razao_social?.trim() ?? "";
      if (!razaoSocial) {
        throw validationError("Razão social obrigatória.");
      }
      if (!data.cnpj || !data.cnpj.trim()) {
        throw validationError(Cnpj.MESSAGE);
      }
    }
  }
}

/**
 * 2º Elo: Verificação de formato (delega aos construtores dos Objetos de Valor).
 */
export class OrganizationFormatDataValidator extends DataValidator<OrganizationValidationPayload> {
  protected handle(data: OrganizationValidationPayload): void {
    if (data.slug && data.slug.trim().length > 0) {
      Slug.create(data.slug);
    }
    if (data.cnpj && data.cnpj.trim().length > 0) {
      Cnpj.create(data.cnpj);
    }
    if (data.cor_marca && data.cor_marca.trim().length > 0) {
      BrandColor.create(data.cor_marca, "brand");
    }
    if (data.cor_superficie && data.cor_superficie.trim().length > 0) {
      BrandColor.create(data.cor_superficie, "surface");
    }
    if (data.telefone && data.telefone.trim().length > 0) {
      Phone.create(data.telefone);
    }
    if (data.email && data.email.trim().length > 0) {
      Email.create(data.email);
    }
    if (data.endereco_cep && data.endereco_cep.trim().length > 0) {
      Cep.create(data.endereco_cep);
    }
  }
}

/**
 * 3º Elo: Unicidade do Slug na plataforma (lê via repositório ou db).
 */
export class OrganizationUniqueSlugDataValidator extends DataValidator<OrganizationValidationPayload> {
  private readonly ctx: OrganizationDataContext;
  private readonly excludeOrgId?: Id<"organizations">;

  constructor(ctx: OrganizationDataContext, excludeOrgId?: Id<"organizations">) {
    super();
    this.ctx = ctx;
    this.excludeOrgId = excludeOrgId;
  }

  protected async handle(data: OrganizationValidationPayload): Promise<void> {
    if (!data.slug || !data.slug.trim()) {
      return;
    }

    const normalized = Slug.normalize(data.slug);
    const existing = isRepositoryReader(this.ctx)
      ? await this.ctx.findDocBySlug(normalized)
      : await this.ctx.db
          .query("organizations")
          .withIndex("by_slug", (q) => q.eq("slug", normalized))
          .unique();

    if (existing && existing._id !== this.excludeOrgId) {
      throw conflict("Já existe uma ONG com este slug.");
    }
  }
}

/**
 * 4º Elo: Unicidade do CNPJ na plataforma (lê via repositório ou db).
 */
export class OrganizationUniqueCnpjDataValidator extends DataValidator<OrganizationValidationPayload> {
  private readonly ctx: OrganizationDataContext;
  private readonly excludeOrgId?: Id<"organizations">;

  constructor(ctx: OrganizationDataContext, excludeOrgId?: Id<"organizations">) {
    super();
    this.ctx = ctx;
    this.excludeOrgId = excludeOrgId;
  }

  protected async handle(data: OrganizationValidationPayload): Promise<void> {
    if (!data.cnpj || !data.cnpj.trim()) {
      return;
    }

    const normalized = Cnpj.normalize(data.cnpj);
    const existing = isRepositoryReader(this.ctx)
      ? await this.ctx.findDocByCnpj(normalized)
      : await this.ctx.db
          .query("organizations")
          .withIndex("by_cnpj", (q) => q.eq("cnpj", normalized))
          .unique();

    if (existing && existing._id !== this.excludeOrgId) {
      throw conflict("Já existe uma ONG com este CNPJ.");
    }
  }
}

/**
 * 5º Elo: Bairro válido e ativo (lê via repositório ou db).
 */
export class OrganizationActiveBairroDataValidator extends DataValidator<OrganizationValidationPayload> {
  private readonly ctx: OrganizationDataContext;

  constructor(ctx: OrganizationDataContext) {
    super();
    this.ctx = ctx;
  }

  protected async handle(data: OrganizationValidationPayload): Promise<void> {
    if (!data.bairro_id) {
      return;
    }

    const bairro = isRepositoryReader(this.ctx)
      ? await this.ctx.findBairroById(data.bairro_id)
      : await this.ctx.db.get("bairros", data.bairro_id);

    if (!bairro || !bairro.ativo) {
      throw validationError("Bairro inválido ou inativo.");
    }
  }
}

/**
 * Fábrica da cadeia de validação de organização.
 */
export function organizationDataValidator(
  ctx: OrganizationDataContext,
  mode: OrganizationValidationMode,
  options?: { excludeOrgId?: Id<"organizations"> },
): DataValidator<OrganizationValidationPayload> {
  const required = new OrganizationRequiredFieldsDataValidator(mode);
  const format = new OrganizationFormatDataValidator();
  const uniqueSlug = new OrganizationUniqueSlugDataValidator(ctx, options?.excludeOrgId);
  const uniqueCnpj = new OrganizationUniqueCnpjDataValidator(ctx, options?.excludeOrgId);
  const activeBairro = new OrganizationActiveBairroDataValidator(ctx);

  required
    .setNext(format)
    .setNext(uniqueSlug)
    .setNext(uniqueCnpj)
    .setNext(activeBairro);

  return required;
}
