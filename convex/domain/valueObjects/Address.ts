import { Cep } from "./Cep";

/**
 * Endereço como um conceito só, em vez de quatro campos soltos. Todos os
 * campos são opcionais, como hoje. O banco continua guardando os campos planos
 * (`endereco_*`); a conversão é feita por `fromFields`/`toFields`.
 */
export type AddressFields = {
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
};

export class Address {
  readonly logradouro?: string;
  readonly numero?: string;
  readonly complemento?: string;
  readonly cep?: Cep;

  private constructor(
    logradouro?: string,
    numero?: string,
    complemento?: string,
    cep?: Cep,
  ) {
    this.logradouro = logradouro;
    this.numero = numero;
    this.complemento = complemento;
    this.cep = cep;
  }

  /** Monta a partir da entrada do formulário: o CEP, se vier, precisa ser válido. */
  static create(fields: AddressFields): Address {
    const cep = fields.endereco_cep?.trim();
    return new Address(
      fields.endereco_logradouro?.trim() || undefined,
      fields.endereco_numero?.trim() || undefined,
      fields.endereco_complemento?.trim() || undefined,
      cep ? Cep.create(cep) : undefined,
    );
  }

  toFields(): AddressFields {
    return {
      endereco_logradouro: this.logradouro,
      endereco_numero: this.numero,
      endereco_complemento: this.complemento,
      endereco_cep: this.cep?.value,
    };
  }

  equals(other: Address): boolean {
    return (
      this.logradouro === other.logradouro &&
      this.numero === other.numero &&
      this.complemento === other.complemento &&
      (this.cep && other.cep ? this.cep.equals(other.cep) : this.cep === other.cep)
    );
  }
}
