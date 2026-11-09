import { validationError } from "./errors";

const INVALID_CEP_MESSAGE = "CEP deve ter 8 dígitos.";

function normalize(value: string): string {
  return value.replace(/\D/g, "");
}

export class Cep {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw: string): Cep {
    const value = normalize(raw);
    const error = Cep.validate(value);
    if (error) {
      throw validationError(error);
    }
    return new Cep(value);
  }

  static validate(raw: string): string | null {
    if (normalize(raw).length !== 8) {
      return INVALID_CEP_MESSAGE;
    }
    return null;
  }

  formatted(): string {
    return `${this.value.slice(0, 5)}-${this.value.slice(5)}`;
  }

  equals(other: Cep): boolean {
    return this.value === other.value;
  }
}
