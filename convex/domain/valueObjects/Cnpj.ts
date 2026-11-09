import { validationError } from "../../errors";

/**
 * CNPJ da ONG. Só existe válido: 14 dígitos, dígitos verificadores corretos e
 * sem sequência repetida. `value` guarda só os dígitos, que é o que vai para o
 * banco; `formatted()` devolve a forma de exibição (00.000.000/0000-00).
 */
export class Cnpj {
  static readonly MESSAGE = "CNPJ inválido.";

  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static normalize(raw: string): string {
    return raw.replace(/\D/g, "");
  }

  /** Mesma regra e mensagem de `create`, sem lançar: para o erro de campo na tela. */
  // Arrow: pode ser passada solta como `validate={Cnpj.validate}` sem perder a classe.
  static readonly validate = (raw: string): string | null => {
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
  };

  static create(raw: string): Cnpj {
    const error = Cnpj.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Cnpj(Cnpj.normalize(raw));
  }

  formatted(): string {
    return this.value.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }

  equals(other: Cnpj): boolean {
    return this.value === other.value;
  }
}
