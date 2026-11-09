import type { Id } from "../../_generated/dataModel";
import type { DatabaseReader } from "../../_generated/server";
import { conflict, notFound, validationError } from "../../errors";
import { Cep, Cpf, Email, Phone, Rg } from "../valueObjects";
import { DataValidator } from "./DataValidator";

export type PersonValidationPayload = {
  nome_completo: string;
  cpf?: string;
  rg?: string;
  telefone?: string;
  email?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro_id?: Id<"bairros">;
  data_nascimento?: number;
  data_cadastro_cadunico?: number;
  papeis?: string[];
  observacoes?: string;
};

export type DatabaseContext = {
  db: DatabaseReader;
};

/**
 * 1º Elo: Verificação de campos obrigatórios (presença de nome completo).
 */
export class PersonRequiredFieldsDataValidator extends DataValidator<PersonValidationPayload> {
  protected handle(data: PersonValidationPayload): void {
    if (!data.nome_completo || !data.nome_completo.trim()) {
      throw validationError("Nome completo obrigatório.");
    }
  }
}

/**
 * 2º Elo: Verificação de formato (delega aos construtores dos Objetos de Valor).
 * Executa antes de qualquer consulta ao banco de dados.
 */
export class PersonFormatDataValidator extends DataValidator<PersonValidationPayload> {
  protected handle(data: PersonValidationPayload): void {
    if (data.cpf && data.cpf.trim().length > 0) {
      Cpf.create(data.cpf);
    }
    if (data.rg && data.rg.trim().length > 0) {
      Rg.create(data.rg);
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
 * 3º Elo: Unicidade de CPF dentro da ONG (isolamento multi-tenant ADR 0001).
 */
export class PersonUniqueCpfDataValidator extends DataValidator<PersonValidationPayload> {
  private readonly ctx: DatabaseContext;
  private readonly organizationId: Id<"organizations">;
  private readonly excludePersonId?: Id<"people">;

  constructor(
    ctx: DatabaseContext,
    organizationId: Id<"organizations">,
    excludePersonId?: Id<"people">,
  ) {
    super();
    this.ctx = ctx;
    this.organizationId = organizationId;
    this.excludePersonId = excludePersonId;
  }

  protected async handle(data: PersonValidationPayload): Promise<void> {
    if (!data.cpf || !data.cpf.trim()) {
      return;
    }

    const normalizedCpf = Cpf.normalize(data.cpf);
    const existing = await this.ctx.db
      .query("people")
      .withIndex("by_organization_and_cpf", (q) =>
        q.eq("organization_id", this.organizationId).eq("cpf", normalizedCpf),
      )
      .unique();

    if (existing && existing._id !== this.excludePersonId) {
      throw conflict("Já existe uma pessoa com este CPF.");
    }
  }
}

/**
 * 4º Elo: Unicidade de RG dentro da ONG.
 */
export class PersonUniqueRgDataValidator extends DataValidator<PersonValidationPayload> {
  private readonly ctx: DatabaseContext;
  private readonly organizationId: Id<"organizations">;
  private readonly excludePersonId?: Id<"people">;

  constructor(
    ctx: DatabaseContext,
    organizationId: Id<"organizations">,
    excludePersonId?: Id<"people">,
  ) {
    super();
    this.ctx = ctx;
    this.organizationId = organizationId;
    this.excludePersonId = excludePersonId;
  }

  protected async handle(data: PersonValidationPayload): Promise<void> {
    if (!data.rg || !data.rg.trim()) {
      return;
    }

    const normalizedRg = Rg.normalize(data.rg);
    const existing = await this.ctx.db
      .query("people")
      .withIndex("by_organization_and_rg", (q) =>
        q.eq("organization_id", this.organizationId).eq("rg", normalizedRg),
      )
      .unique();

    if (existing && existing._id !== this.excludePersonId) {
      throw conflict("Já existe uma pessoa com este RG.");
    }
  }
}

/**
 * 5º Elo: Existência e ativação do Bairro referenciado.
 */
export class PersonActiveBairroDataValidator extends DataValidator<PersonValidationPayload> {
  private readonly ctx: DatabaseContext;

  constructor(ctx: DatabaseContext) {
    super();
    this.ctx = ctx;
  }

  protected async handle(data: PersonValidationPayload): Promise<void> {
    if (!data.bairro_id) {
      return;
    }

    const bairro = await this.ctx.db.get("bairros", data.bairro_id);
    if (!bairro) {
      throw notFound("Bairro");
    }

    if (!bairro.ativo) {
      throw validationError("Bairro inativo.");
    }
  }
}

/**
 * Fábrica da cadeia de validação de criação e edição de pessoa.
 * A ordem é estrita: presença -> formato -> CPF único na ONG -> RG único na ONG -> bairro ativo.
 */
export function personDataValidator(
  ctx: DatabaseContext,
  organizationId: Id<"organizations">,
  options?: { excludePersonId?: Id<"people"> },
): DataValidator<PersonValidationPayload> {
  const required = new PersonRequiredFieldsDataValidator();
  const format = new PersonFormatDataValidator();
  const uniqueCpf = new PersonUniqueCpfDataValidator(
    ctx,
    organizationId,
    options?.excludePersonId,
  );
  const uniqueRg = new PersonUniqueRgDataValidator(
    ctx,
    organizationId,
    options?.excludePersonId,
  );
  const activeBairro = new PersonActiveBairroDataValidator(ctx);

  required
    .setNext(format)
    .setNext(uniqueCpf)
    .setNext(uniqueRg)
    .setNext(activeBairro);

  return required;
}
