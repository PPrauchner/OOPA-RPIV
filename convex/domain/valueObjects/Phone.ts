import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para Telefone (10 ou 11 dígitos com DDD).
 */
export class Phone {
  public static readonly MESSAGE = "Telefone deve ter 10 ou 11 dígitos.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.replace(/\D/g, "");
  }

  public static isValid(this: void, raw: string): boolean {
    return Phone.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const digits = Phone.normalize(raw);
    if (digits.length < 10 || digits.length > 11) {
      return Phone.MESSAGE;
    }
    return null;
  }

  public static create(this: void, raw: string): Phone {
    const error = Phone.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Phone(Phone.normalize(raw));
  }

  /** Reidrata um valor gravado sem aplicar novamente as regras de criação. */
  public static fromPersisted(this: void, value: string): Phone {
    return new Phone(value);
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public formatted(): string {
    const digits = this.normalizedValue;
    if (digits.length <= 2) return digits;
    if (digits.length <= 6) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    }
    if (digits.length <= 10) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }

  public equals(other: Phone | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.formatted();
  }
}
