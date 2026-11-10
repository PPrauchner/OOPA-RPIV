import type { Id } from "../../_generated/dataModel";
import { Address } from "../valueObjects/Address";
import { BrandColor } from "../valueObjects/BrandColor";
import { Cnpj } from "../valueObjects/Cnpj";
import { Email } from "../valueObjects/Email";
import { Phone } from "../valueObjects/Phone";
import { Slug } from "../valueObjects/Slug";

export type OrganizationStatus = "ativa" | "suspensa";

export type OrganizationProps = {
  nome: string;
  slug: Slug;
  cidade?: string;
  situacao?: OrganizationStatus;
  cnpj?: Cnpj;
  phone?: Phone;
  email?: Email;
  address?: Address;
  bairroId?: Id<"bairros">;
  razaoSocial?: string;
  nomeFantasia?: string;
  inscricaoEstadual?: string;
  corMarca?: BrandColor;
  corSuperficie?: BrandColor;
  logoStorageId?: Id<"_storage">;
};

export type OrganizationDocument = {
  nome: string;
  slug: string;
  cidade?: string;
  situacao?: OrganizationStatus;
  cnpj?: string;
  telefone?: string;
  email?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro_id?: Id<"bairros">;
  razao_social?: string;
  nome_fantasia?: string;
  inscricao_estadual?: string;
  cor_marca?: string;
  cor_superficie?: string;
  logo_storage_id?: Id<"_storage">;
};

/**
 * Entidade de Domínio Organization.
 * Agrupa os dados institucionais, identidade visual e regras de operação da ONG.
 */
export class Organization {
  private _nome: string;
  private _slug: Slug;
  private _cidade?: string;
  private _situacao: OrganizationStatus;
  private _cnpj?: Cnpj;
  private _phone?: Phone;
  private _email?: Email;
  private _address: Address;
  private _bairroId?: Id<"bairros">;
  private _razaoSocial?: string;
  private _nomeFantasia?: string;
  private _inscricaoEstadual?: string;
  private _corMarca?: BrandColor;
  private _corSuperficie?: BrandColor;
  private _logoStorageId?: Id<"_storage">;

  public constructor(props: OrganizationProps) {
    this._nome = props.nome.trim();
    this._slug = props.slug;
    this._cidade = props.cidade?.trim() || undefined;
    this._situacao = props.situacao ?? "ativa";
    this._cnpj = props.cnpj;
    this._phone = props.phone;
    this._email = props.email;
    this._address = props.address ?? Address.create();
    this._bairroId = props.bairroId;
    this._razaoSocial = props.razaoSocial?.trim() || undefined;
    this._nomeFantasia = props.nomeFantasia?.trim() || undefined;
    this._inscricaoEstadual = props.inscricaoEstadual?.trim() || undefined;
    this._corMarca = props.corMarca;
    this._corSuperficie = props.corSuperficie;
    this._logoStorageId = props.logoStorageId;
  }

  public static fromDocument(doc: OrganizationDocument): Organization {
    return new Organization({
      nome: doc.nome,
      slug: Slug.create(doc.slug),
      cidade: doc.cidade,
      situacao: doc.situacao,
      cnpj: doc.cnpj ? Cnpj.create(doc.cnpj) : undefined,
      phone: doc.telefone ? Phone.create(doc.telefone) : undefined,
      email: doc.email ? Email.create(doc.email) : undefined,
      address: Address.fromFlatFields({
        endereco_logradouro: doc.endereco_logradouro,
        endereco_numero: doc.endereco_numero,
        endereco_complemento: doc.endereco_complemento,
        endereco_cep: doc.endereco_cep,
      }),
      bairroId: doc.bairro_id,
      razaoSocial: doc.razao_social,
      nomeFantasia: doc.nome_fantasia,
      inscricaoEstadual: doc.inscricao_estadual,
      corMarca: doc.cor_marca ? BrandColor.create(doc.cor_marca, "brand") : undefined,
      corSuperficie: doc.cor_superficie
        ? BrandColor.create(doc.cor_superficie, "surface")
        : undefined,
      logoStorageId: doc.logo_storage_id,
    });
  }

  public toDocument(): OrganizationDocument {
    const flatAddress = this._address.toFlatFields();
    return {
      nome: this._nome,
      slug: this._slug.value,
      cidade: this._cidade,
      situacao: this._situacao,
      cnpj: this._cnpj?.value,
      telefone: this._phone?.value,
      email: this._email?.value,
      ...flatAddress,
      bairro_id: this._bairroId,
      razao_social: this._razaoSocial,
      nome_fantasia: this._nomeFantasia,
      inscricao_estadual: this._inscricaoEstadual,
      cor_marca: this._corMarca?.value,
      cor_superficie: this._corSuperficie?.value,
      logo_storage_id: this._logoStorageId,
    };
  }

  /**
   * Indica se a organização está operante. ONGs suspensas não abrem sessões de trabalho.
   */
  public isOperational(): boolean {
    return this._situacao === "ativa";
  }

  /**
   * Suspende a organização.
   */
  public suspend(): void {
    this._situacao = "suspensa";
  }

  /**
   * Reativa a organização.
   */
  public reactivate(): void {
    this._situacao = "ativa";
  }

  public get nome(): string {
    return this._nome;
  }

  public get slug(): Slug {
    return this._slug;
  }

  public get cidade(): string | undefined {
    return this._cidade;
  }

  public get situacao(): OrganizationStatus {
    return this._situacao;
  }

  public get cnpj(): Cnpj | undefined {
    return this._cnpj;
  }

  public get phone(): Phone | undefined {
    return this._phone;
  }

  public get email(): Email | undefined {
    return this._email;
  }

  public get address(): Address {
    return this._address;
  }

  public get bairroId(): Id<"bairros"> | undefined {
    return this._bairroId;
  }

  public get razaoSocial(): string | undefined {
    return this._razaoSocial;
  }

  public get nomeFantasia(): string | undefined {
    return this._nomeFantasia;
  }

  public get inscricaoEstadual(): string | undefined {
    return this._inscricaoEstadual;
  }

  public get corMarca(): BrandColor | undefined {
    return this._corMarca;
  }

  public get corSuperficie(): BrandColor | undefined {
    return this._corSuperficie;
  }

  public get logoStorageId(): Id<"_storage"> | undefined {
    return this._logoStorageId;
  }
}
