import { validationError } from "../../errors";

/** Telefone com DDD: 10 (fixo) ou 11 (celular) dígitos. */
export class Phone {
  static readonly MESSAGE = "Telefone deve ter 10 ou 11 dígitos.";

  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static normalize(raw: string): string {
    return raw.replace(/\D/g, "");
  }

  // Arrow: pode ser passada solta como `validate={Phone.validate}` sem perder a classe.
  static readonly validate = (raw: string): string | null => {
    const digits = Phone.normalize(raw);
    return digits.length >= 10 && digits.length <= 11 ? null : Phone.MESSAGE;
  };

  static create(raw: string): Phone {
    const error = Phone.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Phone(Phone.normalize(raw));
  }

  formatted(): string {
    return this.value.length === 11
      ? this.value.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3")
      : this.value.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
  }

  equals(other: Phone): boolean {
    return this.value === other.value;
  }
}
