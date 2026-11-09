import { validationError } from "./errors";

const INVALID_EMAIL_MESSAGE = "Email inválido.";

function normalize(value: string): string {
  return value.trim();
}

export class Email {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw: string): Email {
    const value = normalize(raw);
    const error = Email.validate(value);
    if (error) {
      throw validationError(error);
    }
    return new Email(value);
  }

  static validate(raw: string): string | null {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalize(raw))) {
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
