import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para RG.
 * O formato aceita de 5 a 9 caracteres (dígitos e um eventual "X" final).
 */
export class Rg {
  public static readonly MESSAGE = "RG deve ter entre 5 e 9 caracteres.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  /**
   * Normaliza o RG para caracteres maiúsculos contendo apenas dígitos e eventual "X".
   */
  public static normalize(this: void, raw: string): string {
    return raw.toUpperCase().replace(/[^0-9X]/g, "");
  }

  /**
   * Valida o RG sem lançar exceção, para uso na UI.
   */
  public static isValid(this: void, raw: string): boolean {
    return Rg.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const cleaned = Rg.normalize(raw);
    if (cleaned.length < 5 || cleaned.length > 9) {
      return Rg.MESSAGE;
    }
    return null;
  }

  /**
   * Fábrica estática: cria uma instância válida de RG ou lança validationError.
   */
  public static create(this: void, raw: string): Rg {
    const error = Rg.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Rg(Rg.normalize(raw));
  }

  /** Reidrata um valor gravado sem aplicar novamente as regras de criação. */
  public static fromPersisted(this: void, value: string): Rg {
    return new Rg(value);
  }

  /**
   * Valor normalizado, formato persistido.
   */
  public get value(): string {
    return this.normalizedValue;
  }

  /**
   * Exibição formatada do RG.
   */
  public formatted(): string {
    const raw = this.normalizedValue;
    if (raw.length <= 2) return raw;
    if (raw.length <= 5) return `${raw.slice(0, 2)}.${raw.slice(2)}`;
    if (raw.length <= 8) return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5)}`;
    return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5, 8)}-${raw.slice(8)}`;
  }

  public equals(other: Rg | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.formatted();
  }
}
