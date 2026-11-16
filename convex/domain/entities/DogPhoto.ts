import type { Doc, Id } from "../../_generated/dataModel";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id" | "criado_em" | "criado_por";

/** Campos da tabela `dog_photos` que a entidade guarda. */
export type DogPhotoDocument = Omit<Doc<"dog_photos">, SystemField | ControlField>;
export type DogPhotoInput = DogPhotoDocument;

/**
 * Entidade de Domínio DogPhoto: uma foto da galeria de um animal.
 * O limite de fotos por animal depende do banco e fica no `DogPhotoValidator`.
 */
export class DogPhoto {
  private readonly _dogId: Id<"dogs">;
  private readonly _storageId: Id<"_storage">;
  private readonly _descricao?: string;

  private constructor(props: {
    dogId: Id<"dogs">;
    storageId: Id<"_storage">;
    descricao?: string;
  }) {
    this._dogId = props.dogId;
    this._storageId = props.storageId;
    this._descricao = props.descricao;
  }

  /** Cria uma foto nova. A descrição em branco vira ausente, como sempre foi. */
  public static create(input: DogPhotoInput): DogPhoto {
    return new DogPhoto({
      dogId: input.dog_id,
      storageId: input.storage_id,
      descricao: input.descricao?.trim() || undefined,
    });
  }

  /** Reidrata o que está no banco, sem tratar o texto de novo. */
  public static fromDocument(doc: DogPhotoDocument): DogPhoto {
    return new DogPhoto({
      dogId: doc.dog_id,
      storageId: doc.storage_id,
      descricao: doc.descricao,
    });
  }

  public toDocument(): DogPhotoDocument {
    const document = {
      dog_id: this._dogId,
      storage_id: this._storageId,
      descricao: this._descricao,
    } satisfies Record<keyof DogPhotoDocument, unknown>;
    return document;
  }

  public get dogId(): Id<"dogs"> {
    return this._dogId;
  }

  public get storageId(): Id<"_storage"> {
    return this._storageId;
  }

  public get descricao(): string | undefined {
    return this._descricao;
  }
}
