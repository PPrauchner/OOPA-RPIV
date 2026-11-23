import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { Cnpj } from "../valueObjects/Cnpj";
import { Email } from "../valueObjects/Email";
import { Phone } from "../valueObjects/Phone";
import { Slug } from "../valueObjects/Slug";
import {
  OrganizationProfile,
  type OrganizationProfileDocument,
  type OrganizationProfileInput,
} from "./OrganizationProfile";

type SystemField = "_id" | "_creationTime";
type ControlField = "criado_em" | "criado_por" | "atualizado_em" | "atualizado_por";

/**
 * Campos de domínio da tabela `organizations`. Derivado do schema: se a tabela
 * ganhar um campo, `toDocument()` deixa de compilar até a entidade tratá-lo
 * (regra 6 do PRD #147). Campos de controle (datas e autor) são da aplicação.
 */
export type OrganizationDocument = Omit<Doc<"organizations">, SystemField | ControlField>;

/** O documento como sai do banco: os campos de domínio e, se já gravado, o `_id`. */
export type StoredOrganizationDocument = OrganizationDocument & { _id?: Id<"organizations"> };

export type OrganizationStatus = OrganizationDocument["situacao"];

export type NewOrganizationInput = {
  nome: string;
  cidade: string;
  slug: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
};

function optionalText(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

/** O que mudou no agregado desde que foi carregado: é o que o repository grava. */
export type OrganizationChanges = {
  organization: boolean;
  profile: boolean;
};

/**
 * «entity» Raiz do agregado Organization: a ONG cadastrada na plataforma
 * (tabela `organizations`).
 *
 * Não existe em estado inválido: `create` confere presença e formato. Leitura
 * do banco (`fromDocument`) confia no que já está gravado e não revalida.
 *
 * Telefone e e-mail têm o formato conferido pelos objetos de valor, mas são
 * guardados como foram digitados: é assim que o banco já guarda hoje, e o
 * comprovante mostra o texto gravado. Normalizar seria mudança de regra.
 *
 * A ficha cadastral e a marca (tabela `organization_settings`) são a entidade
 * interna `OrganizationProfile`: tabela e mapeadores próprios, mas só mudam
 * pela raiz (`updateProfile`) e são gravadas pelo mesmo repository. Uma ONG
 * pode não ter ficha: ela nasce quando o coordenador a salva pela primeira vez.
 */
export class Organization {
  /** Vazio até o primeiro `save`: a identidade é dada pelo banco. */
  private readonly _id: Id<"organizations"> | undefined;
  private readonly _nome: string;
  private readonly _cidade: string;
  private readonly _slug: Slug;
  private readonly _cnpj: Cnpj | undefined;
  private readonly _email: string | undefined;
  private readonly _telefone: string | undefined;
  private _situacao: OrganizationStatus;
  private _profile: OrganizationProfile | undefined;
  private readonly _changes: OrganizationChanges = { organization: false, profile: false };

  private constructor(
    id: Id<"organizations"> | undefined,
    nome: string,
    cidade: string,
    slug: Slug,
    cnpj: Cnpj | undefined,
    email: string | undefined,
    telefone: string | undefined,
    situacao: OrganizationStatus,
    profile: OrganizationProfile | undefined,
  ) {
    this._id = id;
    this._nome = nome;
    this._cidade = cidade;
    this._slug = slug;
    this._cnpj = cnpj;
    this._email = email;
    this._telefone = telefone;
    this._situacao = situacao;
    this._profile = profile;
  }

  /**
   * ONG nova: nasce ativa. A ordem das verificações é a de antes da
   * refatoração (presença → formato), para o primeiro erro continuar o mesmo:
   * nome, cidade, slug, CNPJ, telefone, e-mail.
   */
  public static create(input: NewOrganizationInput): Organization {
    const nome = input.nome.trim();
    if (nome.length < 2) {
      throw validationError("Nome da organização deve ter no mínimo 2 caracteres.");
    }
    const cidade = input.cidade.trim();
    if (!cidade) {
      throw validationError("Cidade é obrigatória.");
    }

    const slug = Slug.create(input.slug);
    const cnpjText = optionalText(input.cnpj);
    const cnpj = cnpjText ? Cnpj.create(cnpjText) : undefined;
    const telefone = optionalText(input.telefone);
    if (telefone) {
      Phone.create(telefone);
    }
    const email = optionalText(input.email);
    if (email) {
      Email.create(email);
    }

    return new Organization(undefined, nome, cidade, slug, cnpj, email, telefone, "ativa", undefined);
  }

  /** Reidrata do banco sem revalidar (regra 4 do PRD #147), com a ficha, se houver. */
  public static fromDocument(
    doc: StoredOrganizationDocument,
    profile?: OrganizationProfileDocument,
  ): Organization {
    return new Organization(
      doc._id,
      doc.nome,
      doc.cidade,
      Slug.fromPersisted(doc.slug),
      doc.cnpj ? Cnpj.fromPersisted(doc.cnpj) : undefined,
      doc.email,
      doc.telefone,
      doc.situacao,
      profile ? OrganizationProfile.fromDocument(profile) : undefined,
    );
  }

  public toDocument(): OrganizationDocument {
    const doc = {
      nome: this._nome,
      cidade: this._cidade,
      slug: this._slug.value,
      cnpj: this._cnpj?.value,
      email: this._email,
      telefone: this._telefone,
      situacao: this._situacao,
    } satisfies Record<keyof OrganizationDocument, unknown>;
    return doc;
  }

  /**
   * Suspensa, a ONG continua existindo com os dados preservados, mas ninguém
   * abre sessão de trabalho nela.
   */
  public isOperational(): boolean {
    return this._situacao === "ativa";
  }

  public suspend(): void {
    if (this._situacao === "suspensa") {
      throw validationError("A organização já está suspensa.");
    }
    this._situacao = "suspensa";
    this._changes.organization = true;
  }

  public reactivate(): void {
    if (this._situacao === "ativa") {
      throw validationError("A organização já está ativa.");
    }
    this._situacao = "ativa";
    this._changes.organization = true;
  }

  /**
   * Substitui a ficha cadastral. A nova ficha confere presença e formato;
   * se recusar, a atual continua valendo.
   */
  public updateProfile(input: OrganizationProfileInput): OrganizationProfile {
    this._profile = OrganizationProfile.create(input);
    this._changes.profile = true;
    return this._profile;
  }

  /** O que o repository precisa gravar numa ONG já carregada. */
  public changes(): Readonly<OrganizationChanges> {
    return this._changes;
  }

  public get profile(): OrganizationProfile | undefined {
    return this._profile;
  }

  public get id(): Id<"organizations"> | undefined {
    return this._id;
  }

  public get nome(): string {
    return this._nome;
  }

  public get cidade(): string {
    return this._cidade;
  }

  public get slug(): Slug {
    return this._slug;
  }

  public get cnpj(): Cnpj | undefined {
    return this._cnpj;
  }

  public get email(): string | undefined {
    return this._email;
  }

  public get telefone(): string | undefined {
    return this._telefone;
  }

  public get situacao(): OrganizationStatus {
    return this._situacao;
  }
}
