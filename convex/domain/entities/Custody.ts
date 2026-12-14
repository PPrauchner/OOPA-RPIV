import type { Doc, Id } from "../../_generated/dataModel";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id";

/** Campos de domínio da tabela `person_dog_history`, derivados do schema. */
export type CustodyDocument = Omit<Doc<"person_dog_history">, SystemField | ControlField>;

export type CustodyProps = {
  id?: Id<"person_dog_history">;
  dogId?: Id<"dogs">;
  pessoaId: Id<"people">;
  inicio: number;
  fim?: number;
  tipoInicio: string;
  tipoFim?: string;
  occurrenceIdInicio?: Id<"occurrences">;
  occurrenceIdFim?: Id<"occurrences">;
};

/**
 * «entity» Entidade interna de guarda (tabela `person_dog_history`).
 * Pertence ao agregado `Dog`: não tem repository próprio e só muda pela raiz Dog.
 */
export class Custody {
  private _id?: Id<"person_dog_history">;
  private readonly _dogId?: Id<"dogs">;
  private readonly _pessoaId: Id<"people">;
  private readonly _inicio: number;
  private _fim?: number;
  private readonly _tipoInicio: string;
  private _tipoFim?: string;
  private readonly _occurrenceIdInicio?: Id<"occurrences">;
  private _occurrenceIdFim?: Id<"occurrences">;

  public constructor(props: CustodyProps) {
    this._id = props.id;
    this._dogId = props.dogId;
    this._pessoaId = props.pessoaId;
    this._inicio = props.inicio;
    this._fim = props.fim;
    this._tipoInicio = props.tipoInicio;
    this._tipoFim = props.tipoFim;
    this._occurrenceIdInicio = props.occurrenceIdInicio;
    this._occurrenceIdFim = props.occurrenceIdFim;
  }

  public static open(props: {
    pessoaId: Id<"people">;
    inicio: number;
    tipoInicio: string;
    dogId?: Id<"dogs">;
    occurrenceIdInicio?: Id<"occurrences">;
  }): Custody {
    return new Custody({
      dogId: props.dogId,
      pessoaId: props.pessoaId,
      inicio: props.inicio,
      tipoInicio: props.tipoInicio,
      occurrenceIdInicio: props.occurrenceIdInicio,
    });
  }

  public static fromDocument(doc: Doc<"person_dog_history">): Custody {
    return new Custody({
      id: doc._id,
      dogId: doc.dog_id,
      pessoaId: doc.pessoa_id,
      inicio: doc.inicio,
      fim: doc.fim,
      tipoInicio: doc.tipo_inicio,
      tipoFim: doc.tipo_fim,
      occurrenceIdInicio: doc.occurrence_id_inicio,
      occurrenceIdFim: doc.occurrence_id_fim,
    });
  }

  public toDocument(dogId: Id<"dogs">): CustodyDocument {
    return {
      dog_id: this._dogId ?? dogId,
      pessoa_id: this._pessoaId,
      inicio: this._inicio,
      fim: this._fim,
      tipo_inicio: this._tipoInicio,
      tipo_fim: this._tipoFim,
      occurrence_id_inicio: this._occurrenceIdInicio,
      occurrence_id_fim: this._occurrenceIdFim,
    };
  }

  public close(params: {
    em: number;
    tipo: string;
    ocorrencia?: Id<"occurrences">;
  }): void {
    this._fim = params.em;
    this._tipoFim = params.tipo;
    this._occurrenceIdFim = params.ocorrencia;
  }

  public isVigente(): boolean {
    return this._fim === undefined;
  }

  public attachId(id: Id<"person_dog_history">): void {
    this._id = id;
  }

  public get id(): Id<"person_dog_history"> | undefined {
    return this._id;
  }

  public get dogId(): Id<"dogs"> | undefined {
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
}
