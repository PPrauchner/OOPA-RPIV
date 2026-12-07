import type { Doc } from "../../_generated/dataModel";
import {
  collectFieldError,
  type FieldError,
  ValidationException,
  validationError,
} from "../../errors";
import { Cnpj } from "../valueObjects/Cnpj";
import { Email } from "../valueObjects/Email";
import { Phone } from "../valueObjects/Phone";
import { Slug } from "../valueObjects/Slug";

type SystemField = "_id" | "_creationTime";
type ControlField = "criado_em" | "criado_por" | "atualizado_em" | "atualizado_por";

/**
 * Campos de domínio da tabela `organizations`. Derivado do schema: se a tabela
 * ganhar um campo, `toDocument()` deixa de compilar até a entidade tratá-lo
 * (regra 6 do PRD #147). Campos de controle (datas e autor) são da aplicação.
 */
export type OrganizationDocument = Omit<Doc<"organizations">, SystemField | ControlField>;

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

type OrganizationProps = {
  nome: string;
  cidade: string;
  slug: Slug;
  cnpj?: Cnpj;
  email?: string;
  telefone?: string;
  situacao: OrganizationStatus;
};

/**
 * «entity» A ONG cadastrada na plataforma (tabela `organizations`).
 *
 * Não existe em estado inválido: `create` confere presença e formato. Leitura
 * do banco (`fromDocument`) confia no que já está gravado e não revalida.
 *
 * Telefone e e-mail têm o formato conferido pelos objetos de valor, mas são
 * guardados como foram digitados: é assim que o banco já guarda hoje, e o
 * comprovante mostra o texto gravado. Normalizar seria mudança de regra.
 *
 * A ficha cadastral e a marca (tabela `organization_settings`) são outra
 * entidade, `OrganizationProfile`: uma entidade por tabela.
 */
export class Organization {
  private readonly _nome: string;
  private readonly _cidade: string;
  private readonly _slug: Slug;
  private readonly _cnpj: Cnpj | undefined;
  private readonly _email: string | undefined;
  private readonly _telefone: string | undefined;
  private _situacao: OrganizationStatus;

  private constructor(props: OrganizationProps) {
    this._nome = props.nome;
    this._cidade = props.cidade;
    this._slug = props.slug;
    this._cnpj = props.cnpj;
    this._email = props.email;
    this._telefone = props.telefone;
    this._situacao = props.situacao;
  }

  /**
   * ONG nova: nasce ativa. A ordem das verificações é a de antes da
   * refatoração (presença → formato), para o primeiro erro continuar o mesmo:
   * nome, cidade, slug, CNPJ, telefone, e-mail. Todos os erros encontrados são
   * reunidos numa única `ValidationException`.
   */
  public static create(input: NewOrganizationInput): Organization {
    const errors: FieldError[] = [];

    const nome = input.nome.trim();
    if (nome.length < 2) {
      errors.push({
        field: "nome",
        code: "NOME_OBRIGATORIO",
        message: "Nome da organização deve ter no mínimo 2 caracteres.",
      });
    }
    const cidade = input.cidade.trim();
    if (!cidade) {
      errors.push({
        field: "cidade",
        code: "CIDADE_OBRIGATORIA",
        message: "Cidade é obrigatória.",
      });
    }

    const slug = collectFieldError(errors, "slug", "SLUG_INVALIDO", () =>
      Slug.create(input.slug),
    );
    const cnpjText = optionalText(input.cnpj);
    const cnpj = cnpjText
      ? collectFieldError(errors, "cnpj", "CNPJ_INVALIDO", () => Cnpj.create(cnpjText))
      : undefined;
    const telefone = optionalText(input.telefone);
    if (telefone) {
      collectFieldError(errors, "telefone", "TELEFONE_INVALIDO", () => Phone.create(telefone));
    }
    const email = optionalText(input.email);
    if (email) {
      collectFieldError(errors, "email", "EMAIL_INVALIDO", () => Email.create(email));
    }

    if (errors.length > 0 || !slug) {
      throw new ValidationException(errors);
    }

    return new Organization({
      nome,
      cidade,
      slug,
      cnpj,
      email,
      telefone,
      situacao: "ativa",
    });
  }

  /** Reidrata do banco sem revalidar (regra 4 do PRD #147). */
  public static fromDocument(doc: OrganizationDocument): Organization {
    return new Organization({
      nome: doc.nome,
      cidade: doc.cidade,
      slug: Slug.fromPersisted(doc.slug),
      cnpj: doc.cnpj ? Cnpj.fromPersisted(doc.cnpj) : undefined,
      email: doc.email,
      telefone: doc.telefone,
      situacao: doc.situacao,
    });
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
  }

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
