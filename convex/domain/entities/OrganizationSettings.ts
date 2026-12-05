import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { BrandColor, Cep, Cnpj, Email, Phone } from "../valueObjects";

export type OrganizationSettingsProps = {
  organizationId: Id<"organizations">;
  razaoSocial: string;
  nomeFantasia?: string;
  cnpj: string;
  inscricaoEstadual?: string;
  enderecoLogradouro?: string;
  enderecoNumero?: string;
  enderecoComplemento?: string;
  enderecoCep?: string;
  bairroId?: Id<"bairros">;
  telefone?: string;
  email?: string;
  logoStorageId?: Id<"_storage">;
  corMarca?: string;
  corSuperficie?: string;
};

export type CreateOrganizationSettingsProps = {
  organizationId: Id<"organizations">;
  razaoSocial: string;
  nomeFantasia?: string;
  cnpj: string;
  inscricaoEstadual?: string;
  enderecoLogradouro?: string;
  enderecoNumero?: string;
  enderecoComplemento?: string;
  enderecoCep?: string;
  bairroId?: Id<"bairros">;
  telefone?: string;
  email?: string;
  logoStorageId?: Id<"_storage">;
  corMarca?: string;
  corSuperficie?: string;
};

export type OrganizationSettingsDocument = {
  organization_id: Id<"organizations">;
  razao_social: string;
  nome_fantasia?: string;
  cnpj: string;
  inscricao_estadual?: string;
  endereco_logradouro?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_cep?: string;
  bairro_id?: Id<"bairros">;
  telefone?: string;
  email?: string;
  logo_storage_id?: Id<"_storage">;
  cor_marca?: string;
  cor_superficie?: string;
};

// Regra 6: Documento amarrado ao schema da tabela "organization_settings"
type OrganizationSettingsSchemaFields = Omit<
  Doc<"organization_settings">,
  "_id" | "_creationTime" | "atualizado_em" | "atualizado_por"
>;
type _AssertEqual<
  T extends OrganizationSettingsSchemaFields,
  U extends OrganizationSettingsSchemaFields,
> = [T] extends [U] ? ([U] extends [T] ? true : never) : never;
type _VerifyOrganizationSettingsDocument = _AssertEqual<
  OrganizationSettingsDocument,
  OrganizationSettingsSchemaFields
>;
void (null as unknown as _VerifyOrganizationSettingsDocument);

/**
 * Entidade de Domínio OrganizationSettings (tabela "organization_settings").
 * Representa os dados cadastrais, institucionais e identidade visual da ONG.
 */
export class OrganizationSettings {
  private _organizationId: Id<"organizations">;
  private _razaoSocial: string;
  private _nomeFantasia?: string;
  private _cnpj: string;
  private _inscricaoEstadual?: string;
  private _enderecoLogradouro?: string;
  private _enderecoNumero?: string;
  private _enderecoComplemento?: string;
  private _enderecoCep?: string;
  private _bairroId?: Id<"bairros">;
  private _telefone?: string;
  private _email?: string;
  private _logoStorageId?: Id<"_storage">;
  private _corMarca?: string;
  private _corSuperficie?: string;

  public constructor(props: OrganizationSettingsProps) {
    this._organizationId = props.organizationId;
    this._razaoSocial = props.razaoSocial;
    this._nomeFantasia = props.nomeFantasia;
    this._cnpj = props.cnpj;
    this._inscricaoEstadual = props.inscricaoEstadual;
    this._enderecoLogradouro = props.enderecoLogradouro;
    this._enderecoNumero = props.enderecoNumero;
    this._enderecoComplemento = props.enderecoComplemento;
    this._enderecoCep = props.enderecoCep;
    this._bairroId = props.bairroId;
    this._telefone = props.telefone;
    this._email = props.email;
    this._logoStorageId = props.logoStorageId;
    this._corMarca = props.corMarca;
    this._corSuperficie = props.corSuperficie;
  }

  /**
   * Cria uma nova instância validando presença e formato (Regra 4).
   */
  public static create(props: CreateOrganizationSettingsProps): OrganizationSettings {
    const razaoSocial = props.razaoSocial?.trim() ?? "";
    if (!razaoSocial) {
      throw validationError("Razão social obrigatória.");
    }

    if (!props.cnpj || !props.cnpj.trim()) {
      throw validationError(Cnpj.MESSAGE);
    }
    const cnpj = Cnpj.create(props.cnpj).value;

    const email = props.email && props.email.trim() ? Email.create(props.email).value : undefined;
    const telefone = props.telefone && props.telefone.trim() ? Phone.create(props.telefone).value : undefined;
    const cep = props.enderecoCep && props.enderecoCep.trim() ? Cep.create(props.enderecoCep).value : undefined;
    const corMarca = props.corMarca && props.corMarca.trim()
      ? BrandColor.create(props.corMarca, "brand").value
      : undefined;
    const corSuperficie = props.corSuperficie && props.corSuperficie.trim()
      ? BrandColor.create(props.corSuperficie, "surface").value
      : undefined;

    return new OrganizationSettings({
      organizationId: props.organizationId,
      razaoSocial,
      nomeFantasia: props.nomeFantasia?.trim() || undefined,
      cnpj,
      inscricaoEstadual: props.inscricaoEstadual?.trim() || undefined,
      enderecoLogradouro: props.enderecoLogradouro?.trim() || undefined,
      enderecoNumero: props.enderecoNumero?.trim() || undefined,
      enderecoComplemento: props.enderecoComplemento?.trim() || undefined,
      enderecoCep: cep,
      bairroId: props.bairroId,
      telefone,
      email,
      logoStorageId: props.logoStorageId,
      corMarca,
      corSuperficie,
    });
  }

  /**
   * Reconstitui os settings a partir do banco de dados confiando nos dados salvos (Regra 4).
   */
  public static fromDocument(
    doc: OrganizationSettingsDocument | Doc<"organization_settings">,
  ): OrganizationSettings {
    return new OrganizationSettings({
      organizationId: doc.organization_id,
      razaoSocial: doc.razao_social,
      nomeFantasia: doc.nome_fantasia,
      cnpj: doc.cnpj,
      inscricaoEstadual: doc.inscricao_estadual,
      enderecoLogradouro: doc.endereco_logradouro,
      enderecoNumero: doc.endereco_numero,
      enderecoComplemento: doc.endereco_complemento,
      enderecoCep: doc.endereco_cep,
      bairroId: doc.bairro_id,
      telefone: doc.telefone,
      email: doc.email,
      logoStorageId: doc.logo_storage_id,
      corMarca: doc.cor_marca,
      corSuperficie: doc.cor_superficie,
    });
  }

  /**
   * Converte a entidade de volta para o documento da tabela.
   */
  public toDocument(): OrganizationSettingsDocument {
    return {
      organization_id: this._organizationId,
      razao_social: this._razaoSocial,
      nome_fantasia: this._nomeFantasia,
      cnpj: this._cnpj,
      inscricao_estadual: this._inscricaoEstadual,
      endereco_logradouro: this._enderecoLogradouro,
      endereco_numero: this._enderecoNumero,
      endereco_complemento: this._enderecoComplemento,
      endereco_cep: this._enderecoCep,
      bairro_id: this._bairroId,
      telefone: this._telefone,
      email: this._email,
      logo_storage_id: this._logoStorageId,
      cor_marca: this._corMarca,
      cor_superficie: this._corSuperficie,
    };
  }

  public get organizationId(): Id<"organizations"> {
    return this._organizationId;
  }

  public get razaoSocial(): string {
    return this._razaoSocial;
  }

  public get nomeFantasia(): string | undefined {
    return this._nomeFantasia;
  }

  public get cnpj(): string {
    return this._cnpj;
  }

  public get inscricaoEstadual(): string | undefined {
    return this._inscricaoEstadual;
  }

  public get enderecoLogradouro(): string | undefined {
    return this._enderecoLogradouro;
  }

  public get enderecoNumero(): string | undefined {
    return this._enderecoNumero;
  }

  public get enderecoComplemento(): string | undefined {
    return this._enderecoComplemento;
  }

  public get enderecoCep(): string | undefined {
    return this._enderecoCep;
  }

  public get bairroId(): Id<"bairros"> | undefined {
    return this._bairroId;
  }

  public get telefone(): string | undefined {
    return this._telefone;
  }

  public get email(): string | undefined {
    return this._email;
  }

  public get logoStorageId(): Id<"_storage"> | undefined {
    return this._logoStorageId;
  }

  public get corMarca(): string | undefined {
    return this._corMarca;
  }

  public get corSuperficie(): string | undefined {
    return this._corSuperficie;
  }
}
