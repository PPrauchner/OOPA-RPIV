import { Cep } from "./cep";
import { validationError } from "./errors";

export type AddressInput = {
  logradouro?: string;
  numero?: string;
  complemento?: string;
  cep?: string;
};

export type AddressValue = {
  readonly logradouro?: string;
  readonly numero?: string;
  readonly complemento?: string;
  readonly cep?: Cep;
};

function normalizeOptional(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

export class Address {
  readonly value: AddressValue;

  private constructor(value: AddressValue) {
    this.value = Object.freeze(value);
    Object.freeze(this);
  }

  static create(raw: AddressInput): Address {
    const error = Address.validate(raw);
    if (error) {
      throw validationError(error);
    }

    const cep = normalizeOptional(raw.cep)?.replace(/\D/g, "");
    return new Address({
      logradouro: normalizeOptional(raw.logradouro),
      numero: normalizeOptional(raw.numero),
      complemento: normalizeOptional(raw.complemento),
      cep: cep ? Cep.create(cep) : undefined,
    });
  }

  static validate(raw: AddressInput): string | null {
    const cep = normalizeOptional(raw.cep)?.replace(/\D/g, "");
    return cep ? Cep.validate(cep) : null;
  }

  formatted(): string {
    return [
      this.value.logradouro,
      this.value.numero,
      this.value.complemento,
      this.value.cep?.formatted(),
    ]
      .filter((part): part is string => Boolean(part))
      .join(", ");
  }

  equals(other: Address): boolean {
    return (
      this.value.logradouro === other.value.logradouro &&
      this.value.numero === other.value.numero &&
      this.value.complemento === other.value.complemento &&
      (this.value.cep?.value ?? undefined) === (other.value.cep?.value ?? undefined)
    );
  }
}
