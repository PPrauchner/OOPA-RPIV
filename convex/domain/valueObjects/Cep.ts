import { validationError } from "../../errors";

export class Cep {
  static readonly MESSAGE = "CEP deve ter 8 dígitos.";

  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static normalize(raw: string): string {
    return raw.replace(/\D/g, "");
  }

  // Arrow: pode ser passada solta como `validate={Cep.validate}` sem perder a classe.
  static readonly validate = (raw: string): string | null => {
    return /^\d{8}$/.test(Cep.normalize(raw)) ? null : Cep.MESSAGE;
  };

  static create(raw: string): Cep {
    const error = Cep.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Cep(Cep.normalize(raw));
  }

  formatted(): string {
    return this.value.replace(/^(\d{5})(\d{3})$/, "$1-$2");
  }

  equals(other: Cep): boolean {
    return this.value === other.value;
  }
}
