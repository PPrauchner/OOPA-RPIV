import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { OccurrencePhoto } from "./OccurrencePhoto";
import type { OccurrenceCategory } from "./OccurrenceType";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id" | "registrado_por" | "criado_em";

/** Campos da tabela `occurrences` que a entidade guarda. O compilador acusa campo novo no schema. */
export type OccurrenceDocument = Omit<Doc<"occurrences">, SystemField | ControlField>;

export type StoredOccurrenceDocument = OccurrenceDocument & { _id?: Id<"occurrences"> };

export type Severity = OccurrenceDocument["gravidade"];
export type PersonSnapshot = NonNullable<OccurrenceDocument["pessoa_snapshot"]>;

export type RecordOccurrenceInput = {
  dogId: Id<"dogs">;
  type: { id: Id<"occurrence_types">; categoria: OccurrenceCategory; gravidadePadrao: Severity };
  descricao: string;
  dataOcorrencia: number;
  pessoaId?: Id<"people">;
  pessoaSnapshot?: PersonSnapshot;
  bairroId?: Id<"bairros">;
  localDescricao?: string;
  gravidade?: Severity;
  atribuivel?: boolean;
  adoptionPayload?: OccurrenceDocument["adoption_payload"];
  photoStorageIds: Id<"_storage">[];
};

export type RectificationInput = {
  typeId: Id<"occurrence_types">;
  gravidade: Severity;
  descricao: string;
  dataOcorrencia: number;
  photoStorageIds: Id<"_storage">[];
};

export type PublicReportOccurrenceInput = {
  typeId: Id<"occurrence_types">;
  gravidade: Severity;
  descricao: string;
  dataOcorrencia: number;
  dogId?: Id<"dogs">;
  bairroId?: Id<"bairros">;
  localDescricao?: string;
  photoStorageIds: Id<"_storage">[];
};

/** Rotina e clínica são cuidado com o animal; o resto pesa sobre o guardião. */
export function defaultAtribuivelForCategory(category: OccurrenceCategory): boolean {
  return category !== "rotina" && category !== "clinica";
}

/** A gravidade informada por quem registra; sem ela, vale a do tipo. */
export function resolveSeverity(typeDefault: Severity, requested: Severity | undefined): Severity {
  if (!requested) {
    return typeDefault;
  }

  if (requested === "info") {
    throw validationError("Gravidade informativa vem do tipo de ocorrência.");
  }

  if (requested !== "baixa" && requested !== "media" && requested !== "alta") {
    throw validationError("Gravidade inválida.");
  }

  return requested;
}

/**
 * «aggregate root» Ocorrência, com as fotos como entidade interna.
 *
 * É imutável por estrutura: não há operação que altere uma ocorrência. Corrigir
 * é gerar outra com `rectify`, que aponta para a original e não toca nela.
 */
export class Occurrence {
  private readonly document: Readonly<OccurrenceDocument>;
  private readonly _photos: readonly OccurrencePhoto[];
  private readonly _id: Id<"occurrences"> | undefined;

  private constructor(
    document: Readonly<OccurrenceDocument>,
    _photos: readonly OccurrencePhoto[],
    _id?: Id<"occurrences">,
  ) {
    this.document = document;
    this._photos = _photos;
    this._id = _id;
  }

  /** Registro novo, digitado por quem usa o sistema. */
  public static record(input: RecordOccurrenceInput): Occurrence {
    const descricao = input.descricao.trim();
    if (!descricao) {
      throw validationError("Descrição obrigatória.");
    }

    return new Occurrence(
      {
        dog_id: input.dogId,
        pessoa_id: input.pessoaId,
        pessoa_snapshot: input.pessoaSnapshot,
        atribuivel_a_pessoa:
          input.atribuivel ?? defaultAtribuivelForCategory(input.type.categoria),
        occurrence_type_id: input.type.id,
        gravidade: resolveSeverity(input.type.gravidadePadrao, input.gravidade),
        data_ocorrencia: input.dataOcorrencia,
        bairro_id: input.bairroId,
        local_descricao: input.localDescricao?.trim() || undefined,
        descricao,
        adoption_payload: input.adoptionPayload,
      },
      Occurrence.photosOfType(input.photoStorageIds, input.type.id),
    );
  }

  /**
   * Nova ocorrência que corrige a original: repete o contexto dela (animal,
   * pessoa congelada, bairro e local) e não é atribuível a ninguém.
   */
  public static rectify(original: Occurrence, correction: RectificationInput): Occurrence {
    if (!original.id) {
      throw new Error("Só se retifica uma ocorrência já gravada.");
    }
    const descricao = correction.descricao.trim();
    if (!descricao) {
      throw validationError("Descrição da retificação obrigatória.");
    }

    const context = original.document;
    return new Occurrence(
      {
        dog_id: context.dog_id,
        pessoa_id: context.pessoa_id,
        pessoa_snapshot: context.pessoa_snapshot,
        atribuivel_a_pessoa: false,
        occurrence_type_id: correction.typeId,
        gravidade: correction.gravidade,
        data_ocorrencia: correction.dataOcorrencia,
        bairro_id: context.bairro_id,
        local_descricao: context.local_descricao,
        descricao,
        original_id: original.id,
      },
      Occurrence.photosOfType(correction.photoStorageIds, correction.typeId),
    );
  }

  /**
   * Ocorrência convertida de uma denúncia pública. O texto vai como chegou, e
   * as fotos vão sem o tipo, como sempre foi (sem ele, o arquivo não é servido).
   */
  public static fromPublicReport(input: PublicReportOccurrenceInput): Occurrence {
    return new Occurrence(
      {
        dog_id: input.dogId,
        atribuivel_a_pessoa: false,
        occurrence_type_id: input.typeId,
        gravidade: input.gravidade,
        data_ocorrencia: input.dataOcorrencia,
        bairro_id: input.bairroId,
        local_descricao: input.localDescricao,
        descricao: input.descricao,
      },
      input.photoStorageIds.map((storageId) => OccurrencePhoto.create({ storage_id: storageId })),
    );
  }

  /** Reidrata o que está no banco, sem conferir de novo. */
  public static fromDocument(
    { _id, ...document }: StoredOccurrenceDocument,
    photos: readonly OccurrencePhoto[] = [],
  ): Occurrence {
    return new Occurrence(document, photos, _id);
  }

  public toDocument(): OccurrenceDocument {
    const source = this.document;
    const document = {
      dog_id: source.dog_id,
      pessoa_id: source.pessoa_id,
      pessoa_snapshot: source.pessoa_snapshot,
      atribuivel_a_pessoa: source.atribuivel_a_pessoa,
      occurrence_type_id: source.occurrence_type_id,
      gravidade: source.gravidade,
      data_ocorrencia: source.data_ocorrencia,
      bairro_id: source.bairro_id,
      local_descricao: source.local_descricao,
      descricao: source.descricao,
      original_id: source.original_id,
      adoption_payload: source.adoption_payload,
    } satisfies Record<keyof OccurrenceDocument, unknown>;
    return document;
  }

  public get id(): Id<"occurrences"> | undefined {
    return this._id;
  }

  public get photos(): readonly OccurrencePhoto[] {
    return this._photos;
  }

  public get dogId(): Id<"dogs"> | undefined {
    return this.document.dog_id;
  }

  public get pessoaId(): Id<"people"> | undefined {
    return this.document.pessoa_id;
  }

  public get bairroId(): Id<"bairros"> | undefined {
    return this.document.bairro_id;
  }

  public get occurrenceTypeId(): Id<"occurrence_types"> {
    return this.document.occurrence_type_id;
  }

  public get originalId(): Id<"occurrences"> | undefined {
    return this.document.original_id;
  }

  public get gravidade(): Severity {
    return this.document.gravidade;
  }

  public get atribuivelAPessoa(): boolean {
    return this.document.atribuivel_a_pessoa;
  }

  public get dataOcorrencia(): number {
    return this.document.data_ocorrencia;
  }

  private static photosOfType(
    storageIds: Id<"_storage">[],
    typeId: Id<"occurrence_types">,
  ): OccurrencePhoto[] {
    return storageIds.map((storageId) =>
      OccurrencePhoto.create({ storage_id: storageId, occurrence_type_id: typeId }),
    );
  }
}
