import {
  conflict,
  notFound,
  validationError,
} from "../domain/person/errors";
import { Person, type PersonData } from "../domain/person/person";
import type { DataValidator } from "./dataValidator";
import { DataValidator as Validator } from "./dataValidator";

export type PersonValidationInput<TBairroId extends string = string> = Omit<
  PersonData,
  "bairro_id"
> & {
  bairro_id?: TBairroId;
  excludePersonId?: string;
  person?: Person;
};

export type PersonValidationDependencies<TBairroId extends string = string> = {
  isCpfUnique: (
    cpf: string | undefined,
    excludePersonId?: string,
  ) => Promise<boolean>;
  isRgUnique: (
    rg: string | undefined,
    excludePersonId?: string,
  ) => Promise<boolean>;
  getBairroStatus: (bairroId: TBairroId | undefined) => Promise<"active" | "inactive" | "missing">;
};

class RequiredNameValidator<TBairroId extends string> extends Validator<
  PersonValidationInput<TBairroId>
> {
  protected validateCurrent(input: PersonValidationInput<TBairroId>): Promise<void> {
    if (!input.nome_completo.trim()) {
      return Promise.reject(validationError("Nome completo obrigatório."));
    }
    input.nome_completo = input.nome_completo.trim();
    return Promise.resolve();
  }
}

class PersonValueValidator<TBairroId extends string> extends Validator<
  PersonValidationInput<TBairroId>
> {
  protected validateCurrent(input: PersonValidationInput<TBairroId>): Promise<void> {
    input.person = Person.create(input);
    return Promise.resolve();
  }
}

class UniqueCpfValidator<TBairroId extends string> extends Validator<
  PersonValidationInput<TBairroId>
> {
  private readonly dependencies: PersonValidationDependencies<TBairroId>;

  constructor(dependencies: PersonValidationDependencies<TBairroId>) {
    super();
    this.dependencies = dependencies;
  }

  protected async validateCurrent(input: PersonValidationInput<TBairroId>): Promise<void> {
    const unique = await this.dependencies.isCpfUnique(
      input.person?.cpf?.value,
      input.excludePersonId,
    );
    if (!unique) {
      throw conflict("Já existe uma pessoa com este CPF.");
    }
  }
}

class UniqueRgValidator<TBairroId extends string> extends Validator<
  PersonValidationInput<TBairroId>
> {
  private readonly dependencies: PersonValidationDependencies<TBairroId>;

  constructor(dependencies: PersonValidationDependencies<TBairroId>) {
    super();
    this.dependencies = dependencies;
  }

  protected async validateCurrent(input: PersonValidationInput<TBairroId>): Promise<void> {
    const unique = await this.dependencies.isRgUnique(
      input.person?.rg?.value,
      input.excludePersonId,
    );
    if (!unique) {
      throw conflict("Já existe uma pessoa com este RG.");
    }
  }
}

class ActiveBairroValidator<TBairroId extends string> extends Validator<
  PersonValidationInput<TBairroId>
> {
  private readonly dependencies: PersonValidationDependencies<TBairroId>;

  constructor(dependencies: PersonValidationDependencies<TBairroId>) {
    super();
    this.dependencies = dependencies;
  }

  protected async validateCurrent(input: PersonValidationInput<TBairroId>): Promise<void> {
    const status = await this.dependencies.getBairroStatus(input.bairro_id);
    if (status === "missing") {
      throw notFound("Bairro");
    }
    if (status === "inactive") {
      throw validationError("Bairro inativo.");
    }
  }
}

export function personDataValidator<TBairroId extends string = string>(
  dependencies: PersonValidationDependencies<TBairroId>,
): DataValidator<PersonValidationInput<TBairroId>> {
  const name = new RequiredNameValidator<TBairroId>();
  const values = new PersonValueValidator<TBairroId>();
  const cpf = new UniqueCpfValidator(dependencies);
  const rg = new UniqueRgValidator(dependencies);
  const bairro = new ActiveBairroValidator(dependencies);

  name.setNext(values).setNext(cpf).setNext(rg).setNext(bairro);
  return name;
}
