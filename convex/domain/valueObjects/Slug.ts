import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para Slug de identificação pública da ONG na URL.
 * 3 a 40 caracteres com letras minúsculas, números e hífen, sem hífen nas pontas.
 */
export class Slug {
  public static readonly MESSAGE =
    "Slug inválido: use de 3 a 40 caracteres com letras minúsculas, números e hífen.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.trim().toLowerCase();
  }

  public static isValid(this: void, raw: string): boolean {
    return Slug.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const slug = Slug.normalize(raw);
    if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) {
      return Slug.MESSAGE;
    }
    return null;
  }

  public static create(this: void, raw: string): Slug {
    const error = Slug.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Slug(Slug.normalize(raw));
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public formatted(): string {
    return this.normalizedValue;
  }

  public equals(other: Slug | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.normalizedValue;
  }
}
