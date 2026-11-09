import { BrandColor } from "../valueObjects/BrandColor";
import { Cnpj } from "../valueObjects/Cnpj";

/**
 * Ficha cadastral e marca da ONG (tabela `organization_settings`): o que sai
 * nos comprovantes e o que a casca usa para se apresentar como a ONG.
 *
 * Endereço, telefone e e-mail ficam como texto pelo mesmo motivo de
 * `Organization`: hoje o backend não valida o formato deles aqui, e passar a
 * validar seria regra nova.
 */
export type OrganizationProfileInput = {
  razao_social: string;
  nome_fantasia?: string;
  cnpj: string;
  inscricao_estadual?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  telefone?: string;
  email?: string;
  cor_marca?: string;
  cor_superficie?: string;
};

export type OrganizationProfileDocument = {
  razao_social: string;
  nome_fantasia?: string;
  cnpj: string;
  inscricao_estadual?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  telefone?: string;
  email?: string;
  cor_marca?: string;
  cor_superficie?: string;
};

/** Campos de texto livre da ficha, sem regra de formato própria. */
type ProfileTexts = Omit<
  OrganizationProfileDocument,
  "razao_social" | "cnpj" | "cor_marca" | "cor_superficie"
>;

function optionalText(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

export class OrganizationProfile {
  readonly razaoSocial: string;
  readonly cnpj: Cnpj;
  readonly corMarca: BrandColor | undefined;
  readonly corSuperficie: BrandColor | undefined;
  private readonly texts: ProfileTexts;

  private constructor(
    razaoSocial: string,
    cnpj: Cnpj,
    corMarca: BrandColor | undefined,
    corSuperficie: BrandColor | undefined,
    texts: ProfileTexts,
  ) {
    this.razaoSocial = razaoSocial;
    this.cnpj = cnpj;
    this.corMarca = corMarca;
    this.corSuperficie = corSuperficie;
    this.texts = texts;
  }

  static create(input: OrganizationProfileInput): OrganizationProfile {
    const corMarca = input.cor_marca?.trim();
    // Vazia, a barra lateral volta a seguir a cor de marca.
    const corSuperficie = input.cor_superficie?.trim();
    return new OrganizationProfile(
      input.razao_social.trim(),
      Cnpj.create(input.cnpj),
      corMarca ? BrandColor.create(corMarca, "marca") : undefined,
      corSuperficie ? BrandColor.create(corSuperficie, "superficie") : undefined,
      {
        nome_fantasia: optionalText(input.nome_fantasia),
        inscricao_estadual: optionalText(input.inscricao_estadual),
        endereco_logradouro: optionalText(input.endereco_logradouro),
        endereco_numero: optionalText(input.endereco_numero),
        endereco_complemento: optionalText(input.endereco_complemento),
        endereco_cep: optionalText(input.endereco_cep),
        telefone: optionalText(input.telefone),
        email: optionalText(input.email),
      },
    );
  }

  static fromDocument(doc: OrganizationProfileDocument): OrganizationProfile {
    return OrganizationProfile.create(doc);
  }

  toDocument(): OrganizationProfileDocument {
    return {
      razao_social: this.razaoSocial,
      cnpj: this.cnpj.value,
      cor_marca: this.corMarca?.value,
      cor_superficie: this.corSuperficie?.value,
      ...this.texts,
    };
  }

  /** O nome que a ONG mostra: o fantasia, se houver, senão a razão social. */
  displayName(): string {
    return this.texts.nome_fantasia ?? this.razaoSocial;
  }
}
