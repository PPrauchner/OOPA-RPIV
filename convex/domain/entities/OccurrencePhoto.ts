import type { Doc, Id } from "../../_generated/dataModel";

type SystemField = "_id" | "_creationTime";
/** `occurrence_id` é dado pela raiz na hora de gravar. */
type ControlField = "organization_id" | "occurrence_id" | "criado_em" | "criado_por";

/** Campos da tabela `occurrence_photos` que a entidade guarda. */
export type OccurrencePhotoDocument = Omit<Doc<"occurrence_photos">, SystemField | ControlField>;

export type StoredOccurrencePhotoDocument = OccurrencePhotoDocument & {
  _id?: Id<"occurrence_photos">;
};

/**
 * «entity» interna do agregado `Occurrence`: uma foto só nasce junto com a
 * ocorrência e nunca é alterada. Não tem repository nem `Writer` próprios.
 */
export class OccurrencePhoto {
  private readonly document: OccurrencePhotoDocument;
  private readonly _id: Id<"occurrence_photos"> | undefined;

  private constructor(document: OccurrencePhotoDocument, _id?: Id<"occurrence_photos">) {
    this.document = document;
    this._id = _id;
  }

  public static create(input: OccurrencePhotoDocument): OccurrencePhoto {
    return new OccurrencePhoto({ ...input });
  }

  public static fromDocument({ _id, ...document }: StoredOccurrencePhotoDocument): OccurrencePhoto {
    return new OccurrencePhoto(document, _id);
  }

  public toDocument(): OccurrencePhotoDocument {
    const document = {
      occurrence_type_id: this.document.occurrence_type_id,
      storage_id: this.document.storage_id,
      descricao: this.document.descricao,
    } satisfies Record<keyof OccurrencePhotoDocument, unknown>;
    return document;
  }

  public get id(): Id<"occurrence_photos"> | undefined {
    return this._id;
  }

  public get storageId(): Id<"_storage"> {
    return this.document.storage_id;
  }
}
