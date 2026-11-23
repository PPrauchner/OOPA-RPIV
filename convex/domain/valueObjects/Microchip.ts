import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para Microchip de identificação animal.
 * Deve conter exatamente 15 dígitos numéricos.
 */
export class Microchip {
  public static readonly LENGTH = 15;
  public static readonly MESSAGE = "Microchip deve ter exatamente 15 dígitos numéricos.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.replace(/\D/g, "");
  }

  public static isValid(this: void, raw: string): boolean {
    return Microchip.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const digits = Microchip.normalize(raw);
    if (digits.length !== Microchip.LENGTH) {
      return Microchip.MESSAGE;
    }
    return null;
  }

  public static create(this: void, raw: string): Microchip {
    const error = Microchip.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Microchip(Microchip.normalize(raw));
  }

  /** Reidrata um valor gravado sem aplicar novamente as regras de criação. */
  public static fromPersisted(this: void, value: string): Microchip {
    return new Microchip(value);
  }

  public get value(): string {
    return this.normalizedValue;
  }

  /**
   * Formatação para exibição: blocos de 3 dígitos separados por espaço (ex: 123 456 789 012 345).
   */
  public formatted(): string {
    return this.normalizedValue.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
  }

  public equals(other: Microchip | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.formatted();
  }
}
