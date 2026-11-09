import { validationError } from "../../errors";

/**
 * Cor da ONG em hexadecimal `#rrggbb`, guardada em minúsculas. É um matiz, não
 * uma paleta: o tema deriva dela a rampa de tokens preservando os contrastes.
 *
 * Serve à cor de marca e à cor da barra lateral (superfície): a regra é a
 * mesma, só a mensagem muda, para o erro apontar o campo certo.
 */
export type BrandColorKind = "marca" | "superficie";

export class BrandColor {
  static readonly MESSAGES: Record<BrandColorKind, string> = {
    marca: "Cor de marca inválida. Use um hexadecimal como #a8651f.",
    superficie: "Cor da barra lateral inválida. Use um hexadecimal como #1f5ca8.",
  };

  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static normalize(raw: string): string {
    return raw.trim().toLowerCase();
  }

  // Arrow: pode ser passada solta como `validate={BrandColor.validate}` sem perder a classe.
  static readonly validate = (raw: string, kind: BrandColorKind = "marca"): string | null => {
    return /^#[0-9a-f]{6}$/.test(BrandColor.normalize(raw)) ? null : BrandColor.MESSAGES[kind];
  };

  static create(raw: string, kind: BrandColorKind = "marca"): BrandColor {
    const error = BrandColor.validate(raw, kind);
    if (error) {
      throw validationError(error);
    }
    return new BrandColor(BrandColor.normalize(raw));
  }

  formatted(): string {
    return this.value;
  }

  equals(other: BrandColor): boolean {
    return this.value === other.value;
  }
}
