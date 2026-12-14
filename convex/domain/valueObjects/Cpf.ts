import { validationError } from "../../errors";

/**
 * Objeto de Valor imutável para CPF.
 * Não pode existir em estado inválido.
 */
export class Cpf {
  public static readonly MESSAGE = "CPF inválido.";

  private readonly normalizedValue: string;

  private constructor(value: string) {
    this.normalizedValue = value;
  }

  /**
   * Normaliza um valor bruto de CPF removendo caracteres não numéricos.
   */
  public static normalize(this: void, raw: string): string {
    return raw.replace(/\D/g, "");
  }

  /**
   * Valida o formato e dígitos verificadores do CPF sem lançar exceção.
   * Usado pela interface do usuário para feedback de erro em tempo real.
   */
  public static isValid(this: void, raw: string): boolean {
    return Cpf.validate(raw) === null;
  }

  public static validate(this: void, raw: string): string | null {
    const digits = Cpf.normalize(raw);
    if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) {
      return Cpf.MESSAGE;
    }

    const calculateDigit = (slice: string, factor: number) => {
      let total = 0;
      for (const char of slice) {
        total += Number(char) * factor--;
      }
      const remainder = (total * 10) % 11;
      return remainder === 10 ? 0 : remainder;
    };

    const firstDigit = calculateDigit(digits.slice(0, 9), 10);
    const secondDigit = calculateDigit(digits.slice(0, 10), 11);

    if (firstDigit !== Number(digits[9]) || secondDigit !== Number(digits[10])) {
      return Cpf.MESSAGE;
    }

    return null;
  }

  /**
   * Fábrica estática: normaliza, valida e instancia o CPF.
   * Lança `validationError` se o valor for inválido.
   */
  public static create(this: void, raw: string): Cpf {
    const error = Cpf.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Cpf(Cpf.normalize(raw));
  }

  /** Reidrata um valor gravado sem aplicar novamente as regras de criação. */
  public static fromPersisted(this: void, value: string): Cpf {
    return new Cpf(value);
  }

  /**
   * Valor normalizado (apenas 11 dígitos numéricos), formato persistido no banco.
   */
  public get value(): string {
    return this.normalizedValue;
  }

  /**
   * Exibição formatada com máscara padrão (000.000.000-00).
   */
  public formatted(): string {
    const d = this.normalizedValue;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }

  /**
   * Comparação por igualdade estrutural.
   */
  public equals(other: Cpf | null | undefined): boolean {
    if (!other) {
      return false;
    }
    return this.normalizedValue === other.normalizedValue;
  }

  public toString(): string {
    return this.formatted();
  }
}
