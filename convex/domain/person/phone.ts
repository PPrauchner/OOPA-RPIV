import { validationError } from "./errors";

const INVALID_PHONE_MESSAGE = "Telefone deve ter 10 ou 11 dígitos.";

export class Phone {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  /** Forma canônica guardada no documento; vazia quando não sobra nada a guardar. */
  static normalize(value: string): string {
    return value.replace(/\D/g, "");
  }

  static create(raw: string): Phone {
    const value = Phone.normalize(raw);
    const error = Phone.validate(value);
    if (error) {
      throw validationError(error);
    }
    return new Phone(value);
  }

  static validate(raw: string): string | null {
    const digits = Phone.normalize(raw);
    if (digits.length < 10 || digits.length > 11) {
      return INVALID_PHONE_MESSAGE;
    }
    return null;
  }

  formatted(): string {
    const digits = this.value;
    if (digits.length === 10) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }

  equals(other: Phone): boolean {
    return this.value === other.value;
  }
}
