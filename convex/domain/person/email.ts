import { validationError } from "./errors";

const INVALID_EMAIL_MESSAGE = "Email inválido.";

export class Email {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  /** Forma canônica guardada no documento; vazia quando não sobra nada a guardar. */
  static normalize(value: string): string {
    return value.trim();
  }

  static create(raw: string): Email {
    const value = Email.normalize(raw);
    const error = Email.validate(value);
    if (error) {
      throw validationError(error);
    }
    return new Email(value);
  }

  static validate(raw: string): string | null {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Email.normalize(raw))) {
      return INVALID_EMAIL_MESSAGE;
    }
    return null;
  }

  formatted(): string {
    return this.value;
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }
}
