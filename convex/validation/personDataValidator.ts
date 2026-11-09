import {
  conflict,
  notFound,
  validationError,
} from "../domain/person/errors";
import { Person, type PersonData } from "../domain/person/person";
import type { DataValidator } from "./dataValidator";
import { DataValidator as Validator } from "./dataValidator";

export type PersonValidationInput = PersonData & {
  excludePersonId?: string;
  person?: Person;
};

export type PersonValidationDependencies = {
  isCpfUnique: (
    cpf: string | undefined,
    excludePersonId?: string,
  ) => Promise<boolean>;
  isRgUnique: (
    rg: string | undefined,
    excludePersonId?: string,
  ) => Promise<boolean>;
  getBairroStatus: (
    bairroId: string | undefined,
  ) => Promise<"active" | "inactive" | "missing">;
};

class RequiredNameValidator extends Validator<PersonValidationInput> {
  protected validateCurrent(input: PersonValidationInput): Promise<void> {
    if (!input.nome_completo.trim()) {
      return Promise.reject(validationError("Nome completo obrigatório."));
    }
    input.nome_completo = input.nome_completo.trim();
    return Promise.resolve();
  }
}

class PersonValueValidator extends Validator<PersonValidationInput> {
  protected validateCurrent(input: PersonValidationInput): Promise<void> {
    input.person = Person.create(input);
    return Promise.resolve();
  }
}

class UniqueCpfValidator extends Validator<PersonValidationInput> {
  constructor(
    private readonly dependencies: PersonValidationDependencies,
  ) {
    super();
  }

  protected async validateCurrent(input: PersonValidationInput): Promise<void> {
    const unique = await this.dependencies.isCpfUnique(
      input.person?.cpf?.value,
      input.excludePersonId,
    );
    if (!unique) {
      throw conflict("Já existe uma pessoa com este CPF.");
    }
  }
}

class UniqueRgValidator extends Validator<PersonValidationInput> {
  constructor(
    private readonly dependencies: PersonValidationDependencies,
  ) {
    super();
  }

  protected async validateCurrent(input: PersonValidationInput): Promise<void> {
    const unique = await this.dependencies.isRgUnique(
      input.person?.rg?.value,
      input.excludePersonId,
    );
    if (!unique) {
      throw conflict("Já existe uma pessoa com este RG.");
    }
  }
}

class ActiveBairroValidator extends Validator<PersonValidationInput> {
  constructor(
    private readonly dependencies: PersonValidationDependencies,
  ) {
    super();
  }

  protected async validateCurrent(input: PersonValidationInput): Promise<void> {
    const status = await this.dependencies.getBairroStatus(input.bairro_id);
    if (status === "missing") {
      throw notFound("Bairro");
    }
    if (status === "inactive") {
      throw validationError("Bairro inativo.");
    }
  }
}

export function personDataValidator(
  dependencies: PersonValidationDependencies,
): DataValidator<PersonValidationInput> {
  const name = new RequiredNameValidator();
  const values = new PersonValueValidator();
  const cpf = new UniqueCpfValidator(dependencies);
  const rg = new UniqueRgValidator(dependencies);
  const bairro = new ActiveBairroValidator(dependencies);

  name.setNext(values).setNext(cpf).setNext(rg).setNext(bairro);
  return name;
}
