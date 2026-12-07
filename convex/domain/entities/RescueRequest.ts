import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id" | "criado_por" | "criado_em" | "atualizado_em";

/** Campos da tabela `rescue_requests` que a entidade guarda. */
export type RescueRequestDocument = Omit<Doc<"rescue_requests">, SystemField | ControlField>;

export type StoredRescueRequestDocument = RescueRequestDocument & {
  _id?: Id<"rescue_requests">;
};

export type RescueStatus = RescueRequestDocument["status"];

export type RescueRequestInput = Omit<RescueRequestDocument, "status" | "descricao_ong">;

export type RescueStatusChange = {
  changed: boolean;
  previousStatus: RescueStatus;
};

/**
 * «aggregate root» Solicitação de resgate.
 */
export class RescueRequest {
  private document: RescueRequestDocument;
  private readonly _id: Id<"rescue_requests"> | undefined;

  private constructor(document: RescueRequestDocument, _id?: Id<"rescue_requests">) {
    this.document = document;
    this._id = _id;
  }

  /** Solicitação nova: sempre nasce aberta. */
  public static create(input: RescueRequestInput): RescueRequest {
    const tipo = input.tipo.trim();
    if (!tipo) {
      throw validationError("Tipo de resgate obrigatório.");
    }
    const descricao = input.descricao_solicitante.trim();
    if (!descricao) {
      throw validationError("Descrição obrigatória.");
    }

    return new RescueRequest({
      solicitante_id: input.solicitante_id,
      tipo,
      gravidade: input.gravidade,
      descricao_solicitante: descricao,
      bairro_id: input.bairro_id,
      local_descricao: input.local_descricao?.trim() || undefined,
      status: "aberta",
      dog_id: input.dog_id,
      fotos: input.fotos,
    });
  }

  /** Reidrata o que está no banco, sem conferir de novo. */
  public static fromDocument({ _id, ...document }: StoredRescueRequestDocument): RescueRequest {
    return new RescueRequest(document, _id);
  }

  public toDocument(): RescueRequestDocument {
    const source = this.document;
    const document = {
      solicitante_id: source.solicitante_id,
      tipo: source.tipo,
      gravidade: source.gravidade,
      descricao_solicitante: source.descricao_solicitante,
      bairro_id: source.bairro_id,
      local_descricao: source.local_descricao,
      status: source.status,
      descricao_ong: source.descricao_ong,
      dog_id: source.dog_id,
      fotos: source.fotos,
    } satisfies Record<keyof RescueRequestDocument, unknown>;
    return document;
  }

  /**
   * Qualquer situação pode ir para qualquer outra; repetir a atual não muda
   * nada, para não gravar nem auditar à toa.
   */
  public changeStatus(status: RescueStatus): RescueStatusChange {
    const previousStatus = this.document.status;
    if (previousStatus === status) {
      return { changed: false, previousStatus };
    }
    this.document = { ...this.document, status };
    return { changed: true, previousStatus };
  }

  public describeByOng(descricao: string): void {
    const trimmed = descricao.trim();
    if (!trimmed) {
      throw validationError("Descrição obrigatória.");
    }
    this.document = { ...this.document, descricao_ong: trimmed };
  }

  public get id(): Id<"rescue_requests"> | undefined {
    return this._id;
  }

  public get tipo(): string {
    return this.document.tipo;
  }

  public get gravidade(): RescueRequestDocument["gravidade"] {
    return this.document.gravidade;
  }

  public get status(): RescueStatus {
    return this.document.status;
  }

  public get descricaoOng(): string | undefined {
    return this.document.descricao_ong;
  }

  public get bairroId(): Id<"bairros"> | undefined {
    return this.document.bairro_id;
  }

  public get dogId(): Id<"dogs"> | undefined {
    return this.document.dog_id;
  }

  public get solicitanteId(): Id<"people"> | undefined {
    return this.document.solicitante_id;
  }
}
