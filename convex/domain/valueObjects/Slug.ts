import { validationError } from "../../errors";

/**
 * Identificador público da ONG, usado na rota do portal (`/o/{slug}/denuncia`).
 * De 3 a 40 caracteres, só minúsculas, dígitos e hífen, sem hífen nas pontas.
 * É imutável depois de divulgado, por isso não tem operação de troca.
 */
export class Slug {
  static readonly MESSAGE =
    "Slug inválido: use de 3 a 40 caracteres com letras minúsculas, números e hífen.";

  private static readonly PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static normalize(raw: string): string {
    return raw.trim().toLowerCase();
  }

  // Arrow: pode ser passada solta como `validate={Slug.validate}` sem perder a classe.
  static readonly validate = (raw: string): string | null => {
    return Slug.PATTERN.test(Slug.normalize(raw)) ? null : Slug.MESSAGE;
  };

  static create(raw: string): Slug {
    const error = Slug.validate(raw);
    if (error) {
      throw validationError(error);
    }
    return new Slug(Slug.normalize(raw));
  }

  formatted(): string {
    return this.value;
  }

  equals(other: Slug): boolean {
    return this.value === other.value;
  }
}
