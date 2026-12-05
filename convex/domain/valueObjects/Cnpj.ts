import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para CNPJ.
 * 14 dígitos numéricos com validação dos dois dígitos verificadores.
 */
export class Cnpj {
  public static readonly MESSAGE = "CNPJ inválido.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  public static normalize(this: void, raw: string): string {
    return raw.replace(/\D/g, "");
  }

  public static isValid(this: void, raw: string): boolean {
    return Cnpj.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const digits = Cnpj.normalize(raw);
    if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) {
      return Cnpj.MESSAGE;
    }

    const calculateDigit = (slice: string, weights: number[]) => {
      let total = 0;
      for (let i = 0; i < slice.length; i++) {
        total += Number(slice[i]) * weights[i];
      }
      const remainder = total % 11;
      return remainder < 2 ? 0 : 11 - remainder;
    };

    const firstDigit = calculateDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    const secondDigit = calculateDigit(
      digits.slice(0, 13),
      [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
    );

    if (firstDigit !== Number(digits[12]) || secondDigit !== Number(digits[13])) {
      return Cnpj.MESSAGE;
    }

    return null;
  }

  /**
   * Valor que já está gravado no banco. Não revalida: o dado foi validado
   * quando entrou, e uma regra de formato que mudou depois não pode impedir
   * a leitura de um registro antigo (regra 4 do PRD #147).
   */
  public static fromPersisted(this: void, value: string): Cnpj {
    return new Cnpj(value);
  }

  public static create(this: void, raw: string): Cnpj {
    const error = Cnpj.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Cnpj(Cnpj.normalize(raw));
  }

  public get value(): string {
    return this.normalizedValue;
  }

  public formatted(): string {
    const d = this.normalizedValue;
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }

  public equals(other: Cnpj | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.formatted();
  }
}
