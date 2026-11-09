import { validationError } from "../../errors";

export class Email {
  static readonly MESSAGE = "Email inválido.";

  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static normalize(raw: string): string {
    return raw.trim();
  }

  // Arrow: pode ser passada solta como `validate={Email.validate}` sem perder a classe.
  static readonly validate = (raw: string): string | null => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Email.normalize(raw)) ? null : Email.MESSAGE;
  };

  static create(raw: string): Email {
    const error = Email.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Email(Email.normalize(raw));
  }

  formatted(): string {
    return this.value;
  }

  /** E-mail não diferencia maiúsculas na comparação. */
  equals(other: Email): boolean {
    return this.value.toLowerCase() === other.value.toLowerCase();
  }
}
