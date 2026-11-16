import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para CEP (8 dígitos numéricos).
 */
export class Cep {
  public static readonly MESSAGE = "CEP deve ter 8 dígitos.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.replace(/\D/g, "");
  }

  public static isValid(this: void, raw: string): boolean {
    return Cep.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const digits = Cep.normalize(raw);
    if (!/^\d{8}$/.test(digits)) {
      return Cep.MESSAGE;
    }
    return null;
  }

  public static create(this: void, raw: string): Cep {
    const error = Cep.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Cep(Cep.normalize(raw));
  }

  /** Reidrata um valor gravado sem aplicar novamente as regras de criação. */
  public static fromPersisted(this: void, value: string): Cep {
    return new Cep(value);
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public formatted(): string {
    const digits = this.normalizedValue;
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }

  public equals(other: Cep | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.formatted();
  }
}
