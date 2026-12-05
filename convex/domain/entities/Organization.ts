import type { Doc } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { Cnpj, Email, Phone, Slug } from "../valueObjects";

export type OrganizationStatus = "ativa" | "suspensa";

export type OrganizationProps = {
  nome: string;
  cidade: string;
  slug: string;
  situacao?: OrganizationStatus;
  cnpj?: string;
  email?: string;
  telefone?: string;
};

export type CreateOrganizationProps = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  situacao?: OrganizationStatus;
};

export type OrganizationDocument = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  situacao: OrganizationStatus;
};

// Regra 6: Documento amarrado ao schema da tabela "organizations"
type OrganizationSchemaFields = Omit<
  Doc<"organizations">,
  "_id" | "_creationTime" | "criado_em" | "criado_por" | "atualizado_em" | "atualizado_por"
>;
type _AssertEqual<T extends OrganizationSchemaFields, U extends OrganizationSchemaFields> =
  [T] extends [U] ? ([U] extends [T] ? true : never) : never;
type _VerifyOrganizationDocument = _AssertEqual<
  OrganizationDocument,
  OrganizationSchemaFields
>;
void (null as unknown as _VerifyOrganizationDocument);

/**
 * Entidade de Domínio Organization (tabela "organizations").
 * Representa a organização (tenant) no sistema.
 */
export class Organization {
  private _nome: string;
  private _cidade: string;
  private _slug: string;
  private _situacao: OrganizationStatus;
  private _cnpj?: string;
  private _email?: string;
  private _telefone?: string;

  public constructor(props: OrganizationProps) {
    this._nome = props.nome;
    this._cidade = props.cidade;
    this._slug = props.slug;
    this._situacao = props.situacao ?? "ativa";
    this._cnpj = props.cnpj;
    this._email = props.email;
    this._telefone = props.telefone;
  }

  /**
   * Cria uma nova organização validando formato e obrigatoriedade dos campos (Regra 4).
   */
  public static create(props: CreateOrganizationProps): Organization {
    const nome = props.nome?.trim() ?? "";
    if (nome.length < 2) {
      throw validationError("Nome da organização deve ter no mínimo 2 caracteres.");
    }

    const cidade = props.cidade?.trim() ?? "";
    if (!cidade) {
      throw validationError("Cidade é obrigatória.");
    }

    const slug = Slug.create(props.slug).value;
    const cnpj = props.cnpj && props.cnpj.trim() ? Cnpj.create(props.cnpj).value : undefined;
    const email = props.email && props.email.trim() ? Email.create(props.email).value : undefined;
    const telefone = props.telefone && props.telefone.trim() ? Phone.create(props.telefone).value : undefined;

    return new Organization({
      nome,
      cidade,
      slug,
      cnpj,
      email,
      telefone,
      situacao: props.situacao ?? "ativa",
    });
  }

  /**
   * Reconstitui a organização a partir do banco de dados confiando nos dados gravados (Regra 4).
   * Não revalida formato para proteger a leitura de registros legados.
   */
  public static fromDocument(
    doc: OrganizationDocument | Doc<"organizations">,
  ): Organization {
    return new Organization({
      nome: doc.nome,
      cidade: doc.cidade,
      slug: doc.slug,
      situacao: doc.situacao,
      cnpj: doc.cnpj,
      email: doc.email,
      telefone: doc.telefone,
    });
  }

  /**
   * Converte a entidade de volta para a estrutura de dados persistida na tabela.
   */
  public toDocument(): OrganizationDocument {
    return {
      nome: this._nome,
      cidade: this._cidade,
      slug: this._slug,
      cnpj: this._cnpj,
      email: this._email,
      telefone: this._telefone,
      situacao: this._situacao,
    };
  }

  /**
   * Indica se a organização está operante. ONGs suspensas não abrem sessões de trabalho.
   */
  public isOperational(): boolean {
    return this._situacao === "ativa";
  }

  /**
   * Suspende a organização ativa (Regra 7: regra de estado na entidade).
   */
  public suspend(): void {
    if (this._situacao === "suspensa") {
      throw validationError("A organização já está suspensa.");
    }
    this._situacao = "suspensa";
  }

  /**
   * Reativa a organização suspensa (Regra 7: regra de estado na entidade).
   */
  public reactivate(): void {
    if (this._situacao === "ativa") {
      throw validationError("A organização já está ativa.");
    }
    this._situacao = "ativa";
  }

  public get nome(): string {
    return this._nome;
  }

  public get cidade(): string {
    return this._cidade;
  }

  public get slug(): string {
    return this._slug;
  }

  public get situacao(): OrganizationStatus {
    return this._situacao;
  }

  public get cnpj(): string | undefined {
    return this._cnpj;
  }

  public get email(): string | undefined {
    return this._email;
  }

  public get telefone(): string | undefined {
    return this._telefone;
  }
}
