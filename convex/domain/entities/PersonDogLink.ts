import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id";

/** Campos da tabela `person_dog_history` que a entidade guarda. */
export type PersonDogLinkDocument = Omit<
  Doc<"person_dog_history">,
  SystemField | ControlField
>;

export type PersonDogLinkInput = {
  dog_id: Id<"dogs">;
  pessoa_id: Id<"people">;
  inicio: number;
  tipo_inicio: string;
  occurrence_id_inicio?: Id<"occurrences">;
};

/**
 * Entidade de Domínio PersonDogLink (vínculo / histórico pessoa ↔ animal).
 *
 * Representa um período em que um cão esteve sob a guarda de uma pessoa.
 * Garante que vínculos encerrados não sejam encerrados novamente.
 */
export class PersonDogLink {
  private readonly _dogId: Id<"dogs">;
  private readonly _pessoaId: Id<"people">;
  private readonly _inicio: number;
  private _fim?: number;
  private readonly _tipoInicio: string;
  private _tipoFim?: string;
  private readonly _occurrenceIdInicio?: Id<"occurrences">;
  private _occurrenceIdFim?: Id<"occurrences">;

  private constructor(doc: PersonDogLinkDocument) {
    this._dogId = doc.dog_id;
    this._pessoaId = doc.pessoa_id;
    this._inicio = doc.inicio;
    this._fim = doc.fim;
    this._tipoInicio = doc.tipo_inicio;
    this._tipoFim = doc.tipo_fim;
    this._occurrenceIdInicio = doc.occurrence_id_inicio;
    this._occurrenceIdFim = doc.occurrence_id_fim;
  }

  /** Abre um vínculo novo com a pessoa. */
  public static create(input: PersonDogLinkInput): PersonDogLink {
    if (!Number.isFinite(input.inicio) || input.inicio <= 0) {
      throw validationError("Data de início do vínculo inválida.");
    }
    const tipoInicio = input.tipo_inicio.trim();
    if (!tipoInicio) {
      throw validationError("Tipo de início do vínculo obrigatório.");
    }

    return new PersonDogLink({
      dog_id: input.dog_id,
      pessoa_id: input.pessoa_id,
      inicio: input.inicio,
      tipo_inicio: tipoInicio,
      occurrence_id_inicio: input.occurrence_id_inicio,
    });
  }

  /** Reidrata o registro do banco sem revalidar. */
  public static fromDocument(doc: PersonDogLinkDocument): PersonDogLink {
    return new PersonDogLink(doc);
  }

  public toDocument(): PersonDogLinkDocument {
    const document = {
      dog_id: this._dogId,
      pessoa_id: this._pessoaId,
      inicio: this._inicio,
      fim: this._fim,
      tipo_inicio: this._tipoInicio,
      tipo_fim: this._tipoFim,
      occurrence_id_inicio: this._occurrenceIdInicio,
      occurrence_id_fim: this._occurrenceIdFim,
    } satisfies Record<keyof PersonDogLinkDocument, unknown>;
    return document;
  }

  /**
   * Encerra o vínculo atual (ex.: devolução à ONG, transferência de tutor, óbito).
   * Recusa encerrar o que já foi encerrado.
   */
  public close(data: {
    fim: number;
    tipo_fim: string;
    occurrence_id_fim?: Id<"occurrences">;
  }): void {
    if (this._fim !== undefined) {
      throw validationError("Vínculo já se encontra encerrado.");
    }
    const tipoFim = data.tipo_fim.trim();
    if (!tipoFim) {
      throw validationError("Tipo de encerramento do vínculo é obrigatório.");
    }
    if (!Number.isFinite(data.fim) || data.fim < this._inicio) {
      throw validationError("Data de encerramento não pode ser anterior ao início.");
    }

    this._fim = data.fim;
    this._tipoFim = tipoFim;
    this._occurrenceIdFim = data.occurrence_id_fim;
  }

  public get dogId(): Id<"dogs"> {
    return this._dogId;
  }

  public get pessoaId(): Id<"people"> {
    return this._pessoaId;
  }

  public get inicio(): number {
    return this._inicio;
  }

  public get fim(): number | undefined {
    return this._fim;
  }

  public get tipoInicio(): string {
    return this._tipoInicio;
  }

  public get tipoFim(): string | undefined {
    return this._tipoFim;
  }

  public get occurrenceIdInicio(): Id<"occurrences"> | undefined {
    return this._occurrenceIdInicio;
  }

  public get occurrenceIdFim(): Id<"occurrences"> | undefined {
    return this._occurrenceIdFim;
  }

  public get isVigente(): boolean {
    return this._fim === undefined;
  }
}
