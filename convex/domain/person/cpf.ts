import { validationError } from "./errors";

const INVALID_CPF_MESSAGE = "CPF inválido.";

export class Cpf {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  /** Forma canônica guardada no documento; vazia quando não sobra nada a guardar. */
  static normalize(value: string): string {
    return value.replace(/\D/g, "");
  }

  static create(raw: string): Cpf {
    const value = Cpf.normalize(raw);
    const error = Cpf.validate(value);
    if (error) {
      throw validationError(error);
    }
    return new Cpf(value);
  }

  static validate(raw: string): string | null {
    const digits = Cpf.normalize(raw);
    if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) {
      return INVALID_CPF_MESSAGE;
    }

    const calculateDigit = (slice: string, factor: number) => {
      let total = 0;
      for (const char of slice) {
        total += Number(char) * factor--;
      }
      const remainder = (total * 10) % 11;
      return remainder === 10 ? 0 : remainder;
    };

    const firstDigit = calculateDigit(digits.slice(0, 9), 10);
    const secondDigit = calculateDigit(digits.slice(0, 10), 11);
    if (firstDigit !== Number(digits[9]) || secondDigit !== Number(digits[10])) {
      return INVALID_CPF_MESSAGE;
    }

    return null;
  }

  formatted(): string {
    return `${this.value.slice(0, 3)}.${this.value.slice(3, 6)}.${this.value.slice(6, 9)}-${this.value.slice(9)}`;
  }

  equals(other: Cpf): boolean {
    return this.value === other.value;
  }
}
