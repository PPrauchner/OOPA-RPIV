import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para Email.
 */
export class Email {
  public static readonly MESSAGE = "Email inválido.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.trim().toLowerCase();
  }

  public static isValid(this: void, raw: string): boolean {
    return Email.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim())) {
      return Email.MESSAGE;
    }
    return null;
  }

  public static create(this: void, raw: string): Email {
    const error = Email.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Email(Email.normalize(raw));
  }

  /** Reidrata um valor gravado sem aplicar novamente as regras de criação. */
  public static fromPersisted(this: void, value: string): Email {
    return new Email(value);
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public formatted(): string {
    return this.normalizedValue;
  }

  public equals(other: Email | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.normalizedValue;
  }
}
