import type { Id } from "../../_generated/dataModel";
import { conflict, notFound, validationError } from "../../errors";
import type { PersonLookup } from "../services/PersonService";
import type { Person } from "../entities/Person";
import type { BairroLookup } from "../repositories/BairroLookup";
import { DataValidator } from "./DataValidator";

export type PersonRulesInput = {
  person: Person;
  ownId?: Id<"people">;
};

export class PersonUniqueCpfDataValidator extends DataValidator<PersonRulesInput> {
  private readonly people: PersonLookup;

  constructor(people: PersonLookup) {
    super();
    this.people = people;
  }

  protected async handle({ person, ownId }: PersonRulesInput): Promise<void> {
    if (!person.cpf) {
      return;
    }
    const existingId = await this.people.findIdByCpf(person.cpf);
    if (existingId && existingId !== ownId) {
      throw conflict("Já existe uma pessoa com este CPF.");
    }
  }
}

export class PersonUniqueRgDataValidator extends DataValidator<PersonRulesInput> {
  private readonly people: PersonLookup;

  constructor(people: PersonLookup) {
    super();
    this.people = people;
  }

  protected async handle({ person, ownId }: PersonRulesInput): Promise<void> {
    if (!person.rg) {
      return;
    }
    const existingId = await this.people.findIdByRg(person.rg);
    if (existingId && existingId !== ownId) {
      throw conflict("Já existe uma pessoa com este RG.");
    }
  }
}

export class PersonActiveBairroDataValidator extends DataValidator<PersonRulesInput> {
  private readonly bairros: BairroLookup;

  constructor(bairros: BairroLookup) {
    super();
    this.bairros = bairros;
  }

  protected async handle({ person }: PersonRulesInput): Promise<void> {
    if (!person.bairroId) {
      return;
    }
    const bairro = await this.bairros.findById(person.bairroId);
    if (!bairro) {
      throw notFound("Bairro");
    }
    if (!bairro.ativo) {
      throw validationError("Bairro inativo.");
    }
  }
}

export function personDataValidator(
  people: PersonLookup,
  bairros: BairroLookup,
): DataValidator<PersonRulesInput> {
  const uniqueCpf = new PersonUniqueCpfDataValidator(people);
  const uniqueRg = new PersonUniqueRgDataValidator(people);
  const activeBairro = new PersonActiveBairroDataValidator(bairros);
  uniqueCpf.setNext(uniqueRg).setNext(activeBairro);
  return uniqueCpf;
}
