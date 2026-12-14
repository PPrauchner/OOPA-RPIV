import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { Dog } from "./Dog";

type SystemField = "_id" | "_creationTime";
type ControlField = "organization_id" | "criado_em" | "criado_por";

/** Campos da tabela `castration_requests` que a entidade guarda. */
export type CastrationDocument = Omit<
  Doc<"castration_requests">,
  SystemField | ControlField
>;

/** O documento como sai do banco: os campos de domínio e, se já gravado, o `_id`. */
export type StoredCastrationDocument = CastrationDocument & {
  _id?: Id<"castration_requests">;
};

export type CastrationStatus = CastrationDocument["status"];
export type CastrationAnimalDescription = CastrationDocument["animal_descricao"];

/** O que a tela informa ao pedir a castração. A situação nasce `aguardando`. */
export type CastrationInput = Pick<
  CastrationDocument,
  "pessoa_id" | "dog_id" | "animal_descricao" | "observacoes"
>;

/**
 * Entidade de Domínio CastrationRequest (solicitação de castração).
 *
 * Concentra a regra de situação: só ela decide se a solicitação pode ir de
 * `aguardando` para `agendada`, para `realizada` e assim por diante.
 */
export class CastrationRequest {
  /** Vazio até o primeiro `save`: a identidade é dada pelo banco. */
  private readonly _id: Id<"castration_requests"> | undefined;
  private _pessoaId: Id<"people">;
  private _dogId?: Id<"dogs">;
  private _animalDescricao: CastrationAnimalDescription;
  private _dataSolicitacao: number;
  private _dataAgendada?: number;
  private _status: CastrationStatus;
  private _observacoes?: string;

  private constructor(doc: StoredCastrationDocument) {
    this._id = doc._id;
    this._pessoaId = doc.pessoa_id;
    this._dogId = doc.dog_id;
    this._animalDescricao = doc.animal_descricao;
    this._dataSolicitacao = doc.data_solicitacao;
    this._dataAgendada = doc.data_agendada;
    this._status = doc.status;
    this._observacoes = doc.observacoes;
  }

  /** Abre uma solicitação nova: `aguardando`, na fila a partir de `requestedAt`. */
  public static create(input: CastrationInput, requestedAt: number): CastrationRequest {
    return new CastrationRequest({
      pessoa_id: input.pessoa_id,
      dog_id: input.dog_id,
      animal_descricao: {
        nome: input.animal_descricao.nome?.trim() || undefined,
        especie: input.animal_descricao.especie,
        porte: input.animal_descricao.porte,
        sexo: input.animal_descricao.sexo,
        cor: input.animal_descricao.cor?.trim() || undefined,
      },
      data_solicitacao: requestedAt,
      status: "aguardando",
      observacoes: input.observacoes?.trim() || undefined,
    });
  }

  /** Reidrata o que está no banco, sem tratar os textos de novo. */
  public static fromDocument(doc: StoredCastrationDocument): CastrationRequest {
    return new CastrationRequest(doc);
  }

  public toDocument(): CastrationDocument {
    const document = {
      pessoa_id: this._pessoaId,
      dog_id: this._dogId,
      animal_descricao: this._animalDescricao,
      data_solicitacao: this._dataSolicitacao,
      data_agendada: this._dataAgendada,
      status: this._status,
      observacoes: this._observacoes,
    } satisfies Record<keyof CastrationDocument, unknown>;
    return document;
  }

  /**
   * Muda a situação. Recusa:
   * - `realizada`: só `markDone` conclui, porque conclusão vincula um animal;
   * - `agendada` sem data: uma castração agendada sem data nunca aparece no
   *   calendário nem na fila de agenda, vira um registro invisível.
   * A data informada vale; sem ela, mantém a que já estava.
   */
  public changeStatus(status: CastrationStatus, dataAgendada?: number): void {
    if (status === "realizada") {
      throw validationError("Use a ação de concluir para marcar como realizada.");
    }

    const data = dataAgendada ?? this._dataAgendada;
    if (status === "agendada" && data === undefined) {
      throw validationError("Informe a data agendada para agendar a castração.");
    }

    this._status = status;
    this._dataAgendada = data;
  }

  /** Recusa concluir uma solicitação que já foi concluída. */
  public assertCanMarkDone(): void {
    if (this._status === "realizada") {
      throw validationError("Solicitação já marcada como realizada.");
    }
  }

  /** Conclui a castração e vincula o animal operado. */
  public markDone(dogId: Id<"dogs">): void {
    this.assertCanMarkDone();
    this._status = "realizada";
    this._dogId = dogId;
  }

  /** Reposiciona a solicitação na fila (a fila anda por `data_solicitacao`). */
  public reorder(dataSolicitacao: number): void {
    this._dataSolicitacao = dataSolicitacao;
  }

  /**
   * Animal a cadastrar quando a castração conclui sem animal vinculado: sem
   * microchip nem foto, já castrado, na pessoa que pediu. Ele segue a mesma
   * cadeia do cão (`DogValidator` → `DogRepository`).
   */
  public toNewDog(): Dog {
    return Dog.create({
      nome: this._animalDescricao.nome?.trim() || "Sem nome",
      especie: this._animalDescricao.especie,
      sexo: this._animalDescricao.sexo,
      porte: this._animalDescricao.porte,
      cor_pelagem: this._animalDescricao.cor,
      castrado: true,
      vacinas_em_dia: false,
      status_atual: "na_ong",
      pessoa_atual_id: this._pessoaId,
      observacoes: this._observacoes,
    });
  }

  public get id(): Id<"castration_requests"> | undefined {
    return this._id;
  }

  public get pessoaId(): Id<"people"> {
    return this._pessoaId;
  }

  public get dogId(): Id<"dogs"> | undefined {
    return this._dogId;
  }

  public get animalDescricao(): CastrationAnimalDescription {
    return this._animalDescricao;
  }

  public get dataSolicitacao(): number {
    return this._dataSolicitacao;
  }

  public get dataAgendada(): number | undefined {
    return this._dataAgendada;
  }

  public get status(): CastrationStatus {
    return this._status;
  }

  public get observacoes(): string | undefined {
    return this._observacoes;
  }
}
