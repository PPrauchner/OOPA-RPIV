import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

type SystemField = "_id" | "_creationTime";
type ControlField =
  | "organization_id"
  | "criado_em"
  | "criado_por"
  | "atualizado_em"
  | "atualizado_por";

/** Campos da tabela `occurrence_types` que a entidade guarda. */
export type OccurrenceTypeDocument = Omit<Doc<"occurrence_types">, SystemField | ControlField>;

export type StoredOccurrenceTypeDocument = OccurrenceTypeDocument & {
  _id?: Id<"occurrence_types">;
};

export type OccurrenceCategory = OccurrenceTypeDocument["categoria"];

export type OccurrenceTypeSettings = Pick<
  OccurrenceTypeDocument,
  "categoria" | "requer_foto" | "gravidade_padrao"
>;

/**
 * «aggregate root» Tipo de ocorrência do catálogo da ONG.
 */
export class OccurrenceType {
  /**
   * A retificação acha o tipo dela pelo nome. Renomear esse tipo quebraria a
   * retificação da ONG.
   */
  public static readonly RECTIFICATION_NAME = "Correção/Retificação";

  private document: OccurrenceTypeDocument;
  private readonly _id: Id<"occurrence_types"> | undefined;

  private constructor(document: OccurrenceTypeDocument, _id?: Id<"occurrence_types">) {
    this.document = document;
    this._id = _id;
  }

  /** Tipo novo, já ativo. */
  public static create(input: OccurrenceTypeSettings & { nome: string }): OccurrenceType {
    return new OccurrenceType({
      nome: OccurrenceType.requireName(input.nome),
      categoria: input.categoria,
      requer_foto: input.requer_foto,
      gravidade_padrao: input.gravidade_padrao,
      ativo: true,
    });
  }

  /** Reidrata o que está no banco, sem conferir de novo. */
  public static fromDocument({
    _id,
    ...document
  }: StoredOccurrenceTypeDocument): OccurrenceType {
    return new OccurrenceType(document, _id);
  }

  public toDocument(): OccurrenceTypeDocument {
    const document = {
      nome: this.document.nome,
      categoria: this.document.categoria,
      requer_foto: this.document.requer_foto,
      gravidade_padrao: this.document.gravidade_padrao,
      ativo: this.document.ativo,
    } satisfies Record<keyof OccurrenceTypeDocument, unknown>;
    return document;
  }

  public rename(nome: string): void {
    const normalized = OccurrenceType.requireName(nome);
    if (this.isRectification && normalized !== OccurrenceType.RECTIFICATION_NAME) {
      throw validationError("O tipo de retificação não pode ser renomeado.");
    }
    this.document = { ...this.document, nome: normalized };
  }

  public configure(settings: OccurrenceTypeSettings): void {
    this.document = {
      ...this.document,
      categoria: settings.categoria,
      requer_foto: settings.requer_foto,
      gravidade_padrao: settings.gravidade_padrao,
    };
  }

  /** Liga ou desliga o tipo. Devolve `false` quando já estava assim. */
  public setActive(ativo: boolean): boolean {
    if (this.document.ativo === ativo) {
      return false;
    }
    this.document = { ...this.document, ativo };
    return true;
  }

  public get id(): Id<"occurrence_types"> | undefined {
    return this._id;
  }

  public get nome(): string {
    return this.document.nome;
  }

  public get categoria(): OccurrenceCategory {
    return this.document.categoria;
  }

  public get requerFoto(): boolean {
    return this.document.requer_foto;
  }

  public get gravidadePadrao(): OccurrenceTypeDocument["gravidade_padrao"] {
    return this.document.gravidade_padrao;
  }

  public get ativo(): boolean {
    return this.document.ativo;
  }

  public get isRectification(): boolean {
    return this.document.nome === OccurrenceType.RECTIFICATION_NAME;
  }

  /** Nome sem espaços sobrando, e obrigatório. */
  private static requireName(nome: string): string {
    const normalized = nome.trim().replace(/\s+/g, " ");
    if (!normalized) {
      throw validationError("Nome do tipo obrigatório.");
    }
    return normalized;
  }
}
