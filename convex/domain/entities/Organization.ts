import { validationError } from "../../errors";
import { Cnpj } from "../valueObjects/Cnpj";
import { Slug } from "../valueObjects/Slug";

export type OrganizationStatus = "ativa" | "suspensa";

/**
 * Forma persistida da ONG (tabela `organizations`). Declarada aqui, e não
 * importada do Convex, para o domínio não depender do servidor.
 */
export type OrganizationDocument = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  situacao: OrganizationStatus;
};

export type NewOrganizationInput = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
};

/**
 * A ONG como entidade: identidade pública (`Slug`), CNPJ e situação.
 *
 * Não conhece banco, permissão nem isolamento: buscar por slug ou CNPJ e
 * inserir continuam na infraestrutura (`lib/organizations.ts`), e as regras
 * que consultam o banco ficam na cadeia `organizationDataValidator`.
 *
 * Telefone e e-mail ficam como texto: hoje o backend não valida o formato
 * deles na ONG (só o e-mail no cadastro da plataforma, que a cadeia cobre).
 * Passar a validar seria regra nova, fora de uma refatoração pura.
 */
export class Organization {
  readonly nome: string;
  readonly cidade: string;
  readonly slug: Slug;
  readonly cnpj: Cnpj | undefined;
  readonly email: string | undefined;
  readonly telefone: string | undefined;
  readonly situacao: OrganizationStatus;

  private constructor(
    nome: string,
    cidade: string,
    slug: Slug,
    cnpj: Cnpj | undefined,
    email: string | undefined,
    telefone: string | undefined,
    situacao: OrganizationStatus,
  ) {
    this.nome = nome;
    this.cidade = cidade;
    this.slug = slug;
    this.cnpj = cnpj;
    this.email = email;
    this.telefone = telefone;
    this.situacao = situacao;
  }

  /** ONG nova: nasce ativa. */
  static create(input: NewOrganizationInput): Organization {
    const cnpj = input.cnpj?.trim();
    return new Organization(
      input.nome.trim(),
      input.cidade.trim(),
      Slug.create(input.slug),
      cnpj ? Cnpj.create(cnpj) : undefined,
      input.email?.trim() || undefined,
      input.telefone?.trim() || undefined,
      "ativa",
    );
  }

  static fromDocument(doc: OrganizationDocument): Organization {
    return new Organization(
      doc.nome,
      doc.cidade,
      Slug.create(doc.slug),
      doc.cnpj ? Cnpj.create(doc.cnpj) : undefined,
      doc.email,
      doc.telefone,
      doc.situacao,
    );
  }

  toDocument(): OrganizationDocument {
    return {
      nome: this.nome,
      cidade: this.cidade,
      slug: this.slug.value,
      cnpj: this.cnpj?.value,
      email: this.email,
      telefone: this.telefone,
      situacao: this.situacao,
    };
  }

  /**
   * Suspensa, a ONG continua existindo com os dados preservados, mas ninguém
   * abre sessão de trabalho nela.
   */
  isOperational(): boolean {
    return this.situacao === "ativa";
  }

  suspend(): Organization {
    if (this.situacao === "suspensa") {
      throw validationError("A organização já está suspensa.");
    }
    return this.withStatus("suspensa");
  }

  reactivate(): Organization {
    if (this.situacao === "ativa") {
      throw validationError("A organização já está ativa.");
    }
    return this.withStatus("ativa");
  }

  private withStatus(situacao: OrganizationStatus): Organization {
    return new Organization(
      this.nome,
      this.cidade,
      this.slug,
      this.cnpj,
      this.email,
      this.telefone,
      situacao,
    );
  }
}
