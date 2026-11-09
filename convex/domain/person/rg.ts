import { validationError } from "./errors";

const INVALID_RG_MESSAGE = "RG deve ter entre 5 e 9 caracteres.";

function normalize(value: string): string {
  return value.toUpperCase().replace(/[^0-9X]/g, "");
}

export class Rg {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw: string): Rg {
    const value = normalize(raw);
    const error = Rg.validate(value);
    if (error) {
      throw validationError(error);
    }
    return new Rg(value);
  }

  static validate(raw: string): string | null {
    const cleaned = normalize(raw);
    if (cleaned.length < 5 || cleaned.length > 9) {
      return INVALID_RG_MESSAGE;
    }
    return null;
  }

  formatted(): string {
    const cleaned = this.value;
    const hasTrailingX = cleaned.endsWith("X");
    const digits = cleaned.replace(/X/g, "").slice(0, hasTrailingX ? 8 : 9);
    const raw = hasTrailingX ? `${digits}X` : digits;

    if (raw.length <= 2) {
      return raw;
    }
    if (raw.length <= 5) {
      return `${raw.slice(0, 2)}.${raw.slice(2)}`;
    }
    if (raw.length <= 8) {
      return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5)}`;
    }
    return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5, 8)}-${raw.slice(8)}`;
  }

  equals(other: Rg): boolean {
    return this.value === other.value;
  }
}
