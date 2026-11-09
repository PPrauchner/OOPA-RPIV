import type { Id } from "../../_generated/dataModel";
import { Address } from "../valueObjects/Address";
import { Cpf } from "../valueObjects/Cpf";
import { Email } from "../valueObjects/Email";
import { Phone } from "../valueObjects/Phone";
import { Rg } from "../valueObjects/Rg";

export type PersonAlertLevel = "none" | "yellow" | "red";

export type PersonAlertSummary = {
  level: PersonAlertLevel;
  altaCount: number;
  mediaCount: number;
};

export type OccurrenceWithSeverity = {
  gravidade: string;
  atribuivel_a_pessoa?: boolean;
};

export type PersonProps = {
  nomeCompleto: string;
  cpf?: Cpf;
  rg?: Rg;
  phone?: Phone;
  email?: Email;
  address: Address;
  bairroId?: Id<"bairros">;
  dataNascimento?: number;
  dataCadastroCadunico?: number;
  papeis?: string[];
  observacoes?: string;
};

export type PersonDocument = {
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
  bairro_id?: Id<"bairros">;
  bairro_nome?: string;
  data_nascimento?: number;
  observacoes?: string;
};

/**
 * Entidade de Domínio Person.
 * Composta por Objetos de Valor e detentora das regras e operações de negócio puras.
 */
export class Person {
  private _nomeCompleto: string;
  private _cpf?: Cpf;
  private _rg?: Rg;
  private _phone?: Phone;
  private _email?: Email;
  private _address: Address;
  private _bairroId?: Id<"bairros">;
  private _dataNascimento?: number;
  private _dataCadastroCadunico?: number;
  private _papeis: string[];
  private _observacoes?: string;

  public constructor(props: PersonProps) {
    this._nomeCompleto = props.nomeCompleto.trim();
    this._cpf = props.cpf;
    this._rg = props.rg;
    this._phone = props.phone;
    this._email = props.email;
    this._address = props.address;
    this._bairroId = props.bairroId;
    this._dataNascimento = props.dataNascimento;
    this._dataCadastroCadunico = props.dataCadastroCadunico;
    this._papeis = props.papeis ? [...props.papeis] : [];
    this._observacoes = props.observacoes?.trim() || undefined;
  }

  /**
   * Constrói a entidade a partir de documento do banco de dados (persistência plana).
   */
  public static fromDocument(doc: PersonDocument): Person {
    return new Person({
      nomeCompleto: doc.nome_completo,
      cpf: doc.cpf ? Cpf.create(doc.cpf) : undefined,
      rg: doc.rg ? Rg.create(doc.rg) : undefined,
      phone: doc.telefone ? Phone.create(doc.telefone) : undefined,
      email: doc.email ? Email.create(doc.email) : undefined,
      address: Address.fromFlatFields({
        endereco_logradouro: doc.endereco_logradouro,
        endereco_numero: doc.endereco_numero,
        endereco_complemento: doc.endereco_complemento,
        endereco_cep: doc.endereco_cep,
      }),
      bairroId: doc.bairro_id,
      dataNascimento: doc.data_nascimento,
      dataCadastroCadunico: doc.data_cadastro_cadunico,
      papeis: doc.papeis,
      observacoes: doc.observacoes,
    });
  }

  /**
   * Converte a entidade de volta para o formato de documento persistível.
   */
  public toDocument(): PersonDocument {
    const flatAddress = this._address.toFlatFields();
    return {
      nome_completo: this._nomeCompleto,
      cpf: this._cpf?.value,
      rg: this._rg?.value,
      telefone: this._phone?.value,
      email: this._email?.value,
      ...flatAddress,
      bairro_id: this._bairroId,
      data_nascimento: this._dataNascimento,
      data_cadastro_cadunico: this._dataCadastroCadunico,
      papeis: [...this._papeis],
      observacoes: this._observacoes,
    };
  }

  /**
   * Gera o instantâneo (snapshot) imutável congelado na ocorrência.
   */
  public snapshot(bairroNome?: string | null): PersonSnapshot {
    const flatAddress = this._address.toFlatFields();
    return {
      nome_completo: this._nomeCompleto,
      cpf: this._cpf?.value,
      rg: this._rg?.value,
      telefone: this._phone?.value,
      email: this._email?.value,
      ...flatAddress,
      bairro_id: this._bairroId,
      bairro_nome: bairroNome ?? undefined,
      data_nascimento: this._dataNascimento,
      observacoes: this._observacoes,
    };
  }

  /**
   * Calcula o nível de alerta com base nas ocorrências atribuíveis à pessoa.
   */
  public alertLevel(occurrences: readonly OccurrenceWithSeverity[]): PersonAlertSummary {
    const attributable = occurrences.filter(
      (occurrence) => occurrence.atribuivel_a_pessoa !== false,
    );
    const altaCount = attributable.filter((o) => o.gravidade === "alta").length;
    const mediaCount = attributable.filter((o) => o.gravidade === "media").length;

    let level: PersonAlertLevel = "none";
    if (altaCount > 0) {
      level = "red";
    } else if (mediaCount > 0) {
      level = "yellow";
    }

    return { level, altaCount, mediaCount };
  }

  public get nomeCompleto(): string {
    return this._nomeCompleto;
  }

  public get cpf(): Cpf | undefined {
    return this._cpf;
  }

  public get rg(): Rg | undefined {
    return this._rg;
  }

  public get phone(): Phone | undefined {
    return this._phone;
  }

  public get email(): Email | undefined {
    return this._email;
  }

  public get address(): Address {
    return this._address;
  }

  public get bairroId(): Id<"bairros"> | undefined {
    return this._bairroId;
  }

  public get dataNascimento(): number | undefined {
    return this._dataNascimento;
  }

  public get dataCadastroCadunico(): number | undefined {
    return this._dataCadastroCadunico;
  }

  public get papeis(): readonly string[] {
    return this._papeis;
  }

  public get observacoes(): string | undefined {
    return this._observacoes;
  }
}
