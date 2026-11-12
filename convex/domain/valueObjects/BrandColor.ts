import { validationError } from "../../errors";

export type ColorType = "brand" | "surface";

/**
 * Objeto de Valor imutável para cor hexadecimal (#rrggbb).
 * Utilizado para a cor de marca da ONG e cor de superfície da barra lateral.
 */
export class BrandColor {
  public static readonly BRAND_MESSAGE =
    "Cor de marca inválida. Use um hexadecimal como #a8651f.";
  public static readonly SURFACE_MESSAGE =
    "Cor da barra lateral inválida. Use um hexadecimal como #1f5ca8.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.trim().toLowerCase();
  }

  public static isValid(this: void, raw: string, type: ColorType = "brand"): boolean {
    return BrandColor.validate(raw, type) === null;
  }

  public static validate(this: void, raw: string, type: ColorType = "brand"): string | null {
    const hex = BrandColor.normalize(raw);
    if (!/^#[0-9a-f]{6}$/.test(hex)) {
      return type === "surface" ? BrandColor.SURFACE_MESSAGE : BrandColor.BRAND_MESSAGE;
    }
    return null;
  }

  /**
   * Valor que já está gravado no banco. Não revalida: o dado foi validado
   * quando entrou, e uma regra de formato que mudou depois não pode impedir
   * a leitura de um registro antigo (regra 4 do PRD #147).
   */
  public static fromPersisted(this: void, value: string): BrandColor {
    return new BrandColor(value);
  }

  public static create(this: void, raw: string, type: ColorType = "brand"): BrandColor {
    const error = BrandColor.validate(raw, type);
    if (error) {
      throw validationError(error);
    }
    return new BrandColor(BrandColor.normalize(raw));
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public formatted(): string {
    return this.normalizedValue;
  }

  public equals(other: BrandColor | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.normalizedValue;
  }
}
