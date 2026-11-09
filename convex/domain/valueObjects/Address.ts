import { Cep } from "./Cep";

export type AddressProps = {
  logradouro?: string;
  numero?: string;
  complemento?: string;
  cep?: Cep;
};

export type AddressInput = {
  logradouro?: string;
  numero?: string;
  complemento?: string;
  cep?: Cep | string;
};

export type FlatAddressFields = {
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
};

/**
 * Objeto de Valor composto para Endereço.
 * Agrupa logradouro, número, complemento e CEP (todos opcionais).
 */
export class Address {
  private readonly _logradouro?: string;
  private readonly _numero?: string;
  private readonly _complemento?: string;
  private readonly _cep?: Cep;

  private constructor(props: AddressProps) {
    this._logradouro = props.logradouro;
    this._numero = props.numero;
    this._complemento = props.complemento;
    this._cep = props.cep;
  }

  /**
   * Fábrica estática para construir um Address a partir de dados brutos ou outros VOs.
   * Valida o CEP se fornecido.
   */
  public static create(input?: AddressInput): Address {
    if (!input) {
      return new Address({});
    }

    const logradouro = input.logradouro?.trim() || undefined;
    const numero = input.numero?.trim() || undefined;
    const complemento = input.complemento?.trim() || undefined;

    let cep: Cep | undefined;
    if (input.cep instanceof Cep) {
      cep = input.cep;
    } else if (typeof input.cep === "string" && input.cep.trim().length > 0) {
      cep = Cep.create(input.cep);
    }

    return new Address({
      logradouro,
      numero,
      complemento,
      cep,
    });
  }

  /**
   * Constrói a partir dos campos planos usados no banco de dados.
   */
  public static fromFlatFields(fields: FlatAddressFields): Address {
    return Address.create({
      logradouro: fields.endereco_logradouro,
      numero: fields.endereco_numero,
      complemento: fields.endereco_complemento,
      cep: fields.endereco_cep,
    });
  }

  /**
   * Converte para o formato de campos planos persistidos no esquema do Convex.
   */
  public toFlatFields(): FlatAddressFields {
    return {
      endereco_logradouro: this._logradouro,
      endereco_numero: this._numero,
      endereco_complemento: this._complemento,
      endereco_cep: this._cep?.value,
    };
  }

  public get logradouro(): string | undefined {
    return this._logradouro;
  }

  public get numero(): string | undefined {
    return this._numero;
  }

  public get complemento(): string | undefined {
    return this._complemento;
  }

  public get cep(): Cep | undefined {
    return this._cep;
  }

  /**
   * Formatação amigável do endereço completo.
   */
  public formatted(): string {
    const parts: string[] = [];
    if (this._logradouro) {
      parts.push(this._numero ? `${this._logradouro}, ${this._numero}` : this._logradouro);
    } else if (this._numero) {
      parts.push(`Nº ${this._numero}`);
    }

    if (this._complemento) {
      parts.push(this._complemento);
    }

    if (this._cep) {
      parts.push(`CEP ${this._cep.formatted()}`);
    }

    return parts.join(" - ");
  }

  public equals(other: Address | null | undefined): boolean {
    if (!other) {
      return false;
    }

    const cepEqual =
      (!this._cep && !other._cep) ||
      (this._cep !== undefined && this._cep.equals(other._cep));

    return (
      this._logradouro === other._logradouro &&
      this._numero === other._numero &&
      this._complemento === other._complemento &&
      cepEqual
    );
  }

  public toString(): string {
    return this.formatted();
  }
}
