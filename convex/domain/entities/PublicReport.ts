import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id" | "criado_em";

/** Campos da tabela `public_reports` que a entidade guarda. */
export type PublicReportDocument = Omit<Doc<"public_reports">, SystemField | ControlField>;

export type StoredPublicReportDocument = PublicReportDocument & { _id?: Id<"public_reports"> };

/**
 * «aggregate root» Denúncia pública, só no que a conversão em ocorrência usa:
 * o resto do portal continua fora das camadas (R6 do PRD #162).
 */
export class PublicReport {
  private document: PublicReportDocument;
  private readonly _id: Id<"public_reports"> | undefined;

  private constructor(document: PublicReportDocument, _id?: Id<"public_reports">) {
    this.document = document;
    this._id = _id;
  }

  /** Reidrata o que está no banco, sem conferir de novo. */
  public static fromDocument({ _id, ...document }: StoredPublicReportDocument): PublicReport {
    return new PublicReport(document, _id);
  }

  public toDocument(): PublicReportDocument {
    const source = this.document;
    const document = {
      nome_denunciante: source.nome_denunciante,
      contato: source.contato,
      tipo_denuncia: source.tipo_denuncia,
      descricao: source.descricao,
      bairro_id: source.bairro_id,
      local_descricao: source.local_descricao,
      fotos: source.fotos,
      status: source.status,
      occurrence_id_gerada: source.occurrence_id_gerada,
    } satisfies Record<keyof PublicReportDocument, unknown>;
    return document;
  }

  public assertCanConvert(): void {
    if (this.document.status === "convertido") {
      throw validationError("Denúncia já convertida em ocorrência.");
    }
    if (this.document.status === "arquivado") {
      throw validationError("Denúncia arquivada não pode ser convertida.");
    }
  }

  public markConverted(occurrenceId: Id<"occurrences">): void {
    this.assertCanConvert();
    this.document = {
      ...this.document,
      status: "convertido",
      occurrence_id_gerada: occurrenceId,
    };
  }

  /** Texto da ocorrência: o relato e, se houver, quem denunciou. */
  public occurrenceDescription(): string {
    const contato = [this.document.nome_denunciante, this.document.contato]
      .filter(Boolean)
      .join(" · ");
    return contato
      ? `${this.document.descricao}\n\nDenunciante: ${contato}`
      : this.document.descricao;
  }

  public get id(): Id<"public_reports"> | undefined {
    return this._id;
  }

  public get status(): PublicReportDocument["status"] {
    return this.document.status;
  }

  public get occurrenceIdGerada(): Id<"occurrences"> | undefined {
    return this.document.occurrence_id_gerada;
  }

  public get bairroId(): Id<"bairros"> | undefined {
    return this.document.bairro_id;
  }

  public get localDescricao(): string | undefined {
    return this.document.local_descricao;
  }

  public get fotos(): Id<"_storage">[] {
    return this.document.fotos;
  }
}
