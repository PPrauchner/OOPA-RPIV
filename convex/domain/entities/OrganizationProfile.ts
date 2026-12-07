import type { Doc, Id } from "../../_generated/dataModel";
import { collectFieldError, type FieldError, ValidationException } from "../../errors";
import { BrandColor } from "../valueObjects/BrandColor";
import { Cep } from "../valueObjects/Cep";
import { Cnpj } from "../valueObjects/Cnpj";
import { Email } from "../valueObjects/Email";
import { Phone } from "../valueObjects/Phone";
import type { Bairro } from "./Bairro";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id" | "atualizado_em" | "atualizado_por";
type RelationField = "bairro_id";

/**
 * Campos de domínio da tabela `organization_settings`, derivados do schema
 * (regra 6 do PRD #147). A ONG dona da linha, os campos de controle e a chave
 * estrangeira `bairro_id` (mapeada pelo repository) ficam fora da entidade.
 */
export type OrganizationProfileDocument = Omit<
  Doc<"organization_settings">,
  SystemField | ControlField | RelationField
>;

export type OrganizationProfileInput = {
  razao_social: string;
  nome_fantasia?: string;
  cnpj: string;
  inscricao_estadual?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro?: Bairro;
  telefone?: string;
  email?: string;
  logo_storage_id?: Id<"_storage">;
  cor_marca?: string;
  cor_superficie?: string;
};

type ProfileTexts = Pick<
  OrganizationProfileDocument,
  | "nome_fantasia"
  | "inscricao_estadual"
  | "endereco_logradouro"
  | "endereco_numero"
  | "endereco_complemento"
  | "endereco_cep"
  | "telefone"
  | "email"
>;

function optionalText(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

type OrganizationProfileProps = {
  razaoSocial: string;
  cnpj: Cnpj;
  corMarca?: BrandColor;
  corSuperficie?: BrandColor;
  bairro?: Bairro;
  logoStorageId?: Id<"_storage">;
  texts: ProfileTexts;
};

/**
 * «entity» Ficha cadastral e marca da ONG (tabela `organization_settings`): o
 * que sai nos comprovantes e o que a casca usa para se apresentar como a ONG.
 *
 * CNPJ e cores viram objetos de valor e são gravados normalizados, como já
 * eram. Telefone, e-mail e CEP têm o formato conferido pelos objetos de valor,
 * mas ficam como foram digitados, que é como o banco já guarda.
 */
export class OrganizationProfile {
  private readonly _razaoSocial: string;
  private readonly _cnpj: Cnpj;
  private readonly _corMarca: BrandColor | undefined;
  private readonly _corSuperficie: BrandColor | undefined;
  private readonly _bairro: Bairro | undefined;
  private readonly _logoStorageId: Id<"_storage"> | undefined;
  private readonly _texts: ProfileTexts;

  private constructor(props: OrganizationProfileProps) {
    this._razaoSocial = props.razaoSocial;
    this._cnpj = props.cnpj;
    this._corMarca = props.corMarca;
    this._corSuperficie = props.corSuperficie;
    this._bairro = props.bairro;
    this._logoStorageId = props.logoStorageId;
    this._texts = props.texts;
  }

  /**
   * Ordem de antes da refatoração: razão social e CNPJ obrigatórios, depois o
   * formato de CNPJ, cor de marca, cor da barra lateral, telefone, e-mail e CEP.
   * Todos os erros encontrados são reunidos numa única `ValidationException`.
   */
  public static create(input: OrganizationProfileInput): OrganizationProfile {
    const errors: FieldError[] = [];

    const razaoSocial = input.razao_social.trim();
    if (!razaoSocial) {
      errors.push({
        field: "razao_social",
        code: "RAZAO_SOCIAL_OBRIGATORIA",
        message: "Razão social obrigatória.",
      });
    }

    const hasCnpj = Boolean(input.cnpj.trim());
    if (!hasCnpj) {
      errors.push({
        field: "cnpj",
        code: "CNPJ_OBRIGATORIO",
        message: Cnpj.MESSAGE,
      });
    }

    const cnpj = hasCnpj
      ? collectFieldError(errors, "cnpj", "CNPJ_INVALIDO", () => Cnpj.create(input.cnpj))
      : undefined;
    const corMarcaText = optionalText(input.cor_marca);
    const corMarca = corMarcaText
      ? collectFieldError(errors, "cor_marca", "COR_MARCA_INVALIDA", () =>
          BrandColor.create(corMarcaText, "brand"),
        )
      : undefined;
    // Vazia, a barra lateral volta a seguir a cor de marca.
    const corSuperficieText = optionalText(input.cor_superficie);
    const corSuperficie = corSuperficieText
      ? collectFieldError(errors, "cor_superficie", "COR_SUPERFICIE_INVALIDA", () =>
          BrandColor.create(corSuperficieText, "surface"),
        )
      : undefined;

    const texts: ProfileTexts = {
      nome_fantasia: optionalText(input.nome_fantasia),
      inscricao_estadual: optionalText(input.inscricao_estadual),
      endereco_logradouro: optionalText(input.endereco_logradouro),
      endereco_numero: optionalText(input.endereco_numero),
      endereco_complemento: optionalText(input.endereco_complemento),
      endereco_cep: optionalText(input.endereco_cep),
      telefone: optionalText(input.telefone),
      email: optionalText(input.email),
    };
    if (texts.telefone) {
      collectFieldError(errors, "telefone", "TELEFONE_INVALIDO", () =>
        Phone.create(texts.telefone!),
      );
    }
    if (texts.email) {
      collectFieldError(errors, "email", "EMAIL_INVALIDO", () => Email.create(texts.email!));
    }
    if (texts.endereco_cep) {
      collectFieldError(errors, "endereco_cep", "CEP_INVALIDO", () =>
        Cep.create(texts.endereco_cep!),
      );
    }

    if (errors.length > 0 || !cnpj) {
      throw new ValidationException(errors);
    }

    return new OrganizationProfile({
      razaoSocial,
      cnpj,
      corMarca,
      corSuperficie,
      bairro: input.bairro,
      logoStorageId: input.logo_storage_id,
      texts,
    });
  }

  /** Reidrata do banco sem revalidar (regra 4 do PRD #147). */
  public static fromDocument(doc: OrganizationProfileDocument, bairro?: Bairro): OrganizationProfile {
    return new OrganizationProfile({
      razaoSocial: doc.razao_social,
      cnpj: Cnpj.fromPersisted(doc.cnpj),
      corMarca: doc.cor_marca ? BrandColor.fromPersisted(doc.cor_marca) : undefined,
      corSuperficie: doc.cor_superficie
        ? BrandColor.fromPersisted(doc.cor_superficie)
        : undefined,
      bairro,
      logoStorageId: doc.logo_storage_id,
      texts: {
        nome_fantasia: doc.nome_fantasia,
        inscricao_estadual: doc.inscricao_estadual,
        endereco_logradouro: doc.endereco_logradouro,
        endereco_numero: doc.endereco_numero,
        endereco_complemento: doc.endereco_complemento,
        endereco_cep: doc.endereco_cep,
        telefone: doc.telefone,
        email: doc.email,
      },
    });
  }

  /** Todas as chaves, inclusive as vazias: o `patch` limpa o que foi apagado. */
  public toDocument(): OrganizationProfileDocument {
    const doc = {
      razao_social: this._razaoSocial,
      cnpj: this._cnpj.value,
      logo_storage_id: this._logoStorageId,
      cor_marca: this._corMarca?.value,
      cor_superficie: this._corSuperficie?.value,
      nome_fantasia: this._texts.nome_fantasia,
      inscricao_estadual: this._texts.inscricao_estadual,
      endereco_logradouro: this._texts.endereco_logradouro,
      endereco_numero: this._texts.endereco_numero,
      endereco_complemento: this._texts.endereco_complemento,
      endereco_cep: this._texts.endereco_cep,
      telefone: this._texts.telefone,
      email: this._texts.email,
    } satisfies Record<keyof OrganizationProfileDocument, unknown>;
    return doc;
  }

  /** Nome que a casca mostra: o fantasia, se houver, senão o da plataforma. */
  public displayName(organizationName: string): string {
    return this._texts.nome_fantasia?.trim() || organizationName;
  }

  public get razaoSocial(): string {
    return this._razaoSocial;
  }

  public get cnpj(): Cnpj {
    return this._cnpj;
  }

  public get corMarca(): BrandColor | undefined {
    return this._corMarca;
  }

  public get corSuperficie(): BrandColor | undefined {
    return this._corSuperficie;
  }

  public get bairro(): Bairro | undefined {
    return this._bairro;
  }

  public get logoStorageId(): Id<"_storage"> | undefined {
    return this._logoStorageId;
  }
}
