import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

type SystemField = "_id" | "_creationTime";
type ControlField =
  | "organization_id"
  | "criado_em"
  | "criado_por"
  | "atualizado_em"
  | "atualizado_por";

export type BairroDocument = Omit<Doc<"bairros">, SystemField | ControlField>;

export class Bairro {
  private readonly _id?: Id<"bairros">;
  private readonly _nome: string;
  private _ativo: boolean;

  private constructor(nome: string, ativo: boolean, id?: Id<"bairros">) {
    this._id = id;
    this._nome = nome;
    this._ativo = ativo;
  }

  public static normalizeNome(nome: string): string {
    return nome.trim().replace(/\s+/g, " ");
  }

  public static create(nome: string): Bairro {
    const normalized = Bairro.normalizeNome(nome);
    if (!normalized) {
      throw validationError("Nome do bairro obrigatório.");
    }
    return new Bairro(normalized, true);
  }

  public static fromDocument(document: BairroDocument, id?: Id<"bairros">): Bairro {
    return new Bairro(document.nome, document.ativo, id);
  }

  public setActive(ativo: boolean): boolean {
    if (this._ativo === ativo) {
      return false;
    }
    this._ativo = ativo;
    return true;
  }

  public toDocument(): BairroDocument {
    const document = {
      nome: this._nome,
      ativo: this._ativo,
    } satisfies Record<keyof BairroDocument, unknown>;
    return document;
  }

  public get id(): Id<"bairros"> | undefined {
    return this._id;
  }

  public get nome(): string {
    return this._nome;
  }

  public get ativo(): boolean {
    return this._ativo;
  }
}
