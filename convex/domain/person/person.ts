import { Address } from "./address";
import { Cpf } from "./cpf";
import { Email } from "./email";
import { validationError } from "./errors";
import { Phone } from "./phone";
import { Rg } from "./rg";

export type PersonRole =
  | "tutor"
  | "denunciante"
  | "solicitante_castracao"
  | "solicitante_resgate";

export type PersonData = {
  nome_completo: string;
  cpf?: string;
  rg?: string;
  telefone?: string;
  email?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro_id?: string;
  data_nascimento?: number;
  data_cadastro_cadunico?: number;
  papeis?: PersonRole[];
  observacoes?: string;
};

export type PersonDocument = PersonData;

export type PersonSnapshot = {
  nome_completo: string;
  cpf?: string;
  rg?: string;
  telefone?: string;
  email?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro_id?: string;
  bairro_nome?: string;
  data_nascimento?: number;
  observacoes?: string;
};

export type PersonAlertLevel = "none" | "yellow" | "red";

export type PersonAlertSummary = {
  level: PersonAlertLevel;
  altaCount: number;
  mediaCount: number;
};

export type AttributableOccurrence = {
  gravidade: string;
};

function digitsOnly(value: string | undefined): string | undefined {
  const digits = value?.replace(/\D/g, "");
  return digits || undefined;
}

export class Person {
  readonly nome_completo: string;
  readonly cpf?: Cpf;
  readonly rg?: Rg;
  readonly telefone?: Phone;
  readonly email?: Email;
  readonly endereco: Address;
  readonly bairro_id?: string;
  readonly data_nascimento?: number;
  readonly data_cadastro_cadunico?: number;
  readonly papeis?: readonly PersonRole[];
  readonly observacoes?: string;

  private constructor(data: PersonData) {
    const nome = data.nome_completo.trim();
    if (!nome) {
      throw validationError("Nome completo obrigatório.");
    }

    this.nome_completo = nome;
    const cpf = digitsOnly(data.cpf);
    const rg = data.rg?.toUpperCase().replace(/[^0-9X]/g, "") || undefined;
    const telefone = digitsOnly(data.telefone);
    const email = data.email?.trim() || undefined;
    this.cpf = cpf ? Cpf.create(cpf) : undefined;
    this.rg = rg ? Rg.create(rg) : undefined;
    this.telefone = telefone ? Phone.create(telefone) : undefined;
    this.email = email ? Email.create(email) : undefined;
    this.endereco = Address.create({
      logradouro: data.endereco_logradouro,
      numero: data.endereco_numero,
      complemento: data.endereco_complemento,
      cep: data.endereco_cep,
    });
    this.bairro_id = data.bairro_id;
    this.data_nascimento = data.data_nascimento;
    this.data_cadastro_cadunico = data.data_cadastro_cadunico;
    this.papeis = data.papeis ? Object.freeze([...data.papeis]) : undefined;
    this.observacoes = data.observacoes?.trim() || undefined;
    Object.freeze(this);
  }

  static create(data: PersonData): Person {
    return new Person(data);
  }

  static fromDocument(document: PersonDocument): Person {
    return new Person(document);
  }

  toDocument(): PersonDocument {
    return {
      nome_completo: this.nome_completo,
      cpf: this.cpf?.value,
      rg: this.rg?.value,
      telefone: this.telefone?.value,
      email: this.email?.value,
      endereco_logradouro: this.endereco.value.logradouro,
      endereco_numero: this.endereco.value.numero,
      endereco_complemento: this.endereco.value.complemento,
      endereco_cep: this.endereco.value.cep?.value,
      bairro_id: this.bairro_id,
      data_nascimento: this.data_nascimento,
      data_cadastro_cadunico: this.data_cadastro_cadunico,
      papeis: this.papeis ? [...this.papeis] : undefined,
      observacoes: this.observacoes,
    };
  }

  snapshot(bairroNome?: string): PersonSnapshot {
    return {
      nome_completo: this.nome_completo,
      cpf: this.cpf?.value,
      rg: this.rg?.value,
      telefone: this.telefone?.value,
      email: this.email?.value,
      endereco_logradouro: this.endereco.value.logradouro,
      endereco_numero: this.endereco.value.numero,
      endereco_complemento: this.endereco.value.complemento,
      endereco_cep: this.endereco.value.cep?.value,
      bairro_id: this.bairro_id,
      bairro_nome: bairroNome,
      data_nascimento: this.data_nascimento,
      observacoes: this.observacoes,
    };
  }

  static alertLevel(
    occurrences: readonly AttributableOccurrence[],
  ): PersonAlertSummary {
    const altaCount = occurrences.filter(
      (occurrence) => occurrence.gravidade === "alta",
    ).length;
    const mediaCount = occurrences.filter(
      (occurrence) => occurrence.gravidade === "media",
    ).length;

    let level: PersonAlertLevel = "none";
    if (altaCount > 0) {
      level = "red";
    } else if (mediaCount > 0) {
      level = "yellow";
    }

    return { level, altaCount, mediaCount };
  }
}
