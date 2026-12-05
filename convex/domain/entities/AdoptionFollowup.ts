import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

type SystemField = "_id" | "_creationTime";
type ControlField =
  | "organization_id"
  | "criado_em"
  | "criado_por"
  | "atualizado_em"
  | "atualizado_por";

/** Campos da tabela `adoption_followups` que a entidade guarda. */
export type AdoptionFollowupDocument = Omit<
  Doc<"adoption_followups">,
  SystemField | ControlField
>;

export type AdoptionFollowupStatus = AdoptionFollowupDocument["status"];

export const DAY_IN_MS = 24 * 60 * 60 * 1000;
export const ESCALATION_AFTER_DAYS = 7;

export type AdoptionFollowupInput = {
  dog_id: Id<"dogs">;
  pessoa_id: Id<"people">;
  occurrence_id_adocao: Id<"occurrences">;
  data_adocao: number;
};

/**
 * Soma meses de calendário mantendo o dia correspondente ou ajustando
 * para o último dia do mês quando o mês destino for mais curto (ex. 31 de janeiro -> 30 de abril).
 */
export function addCalendarMonths(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const originalDay = date.getUTCDate();

  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);

  const lastDayOfTargetMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));

  return date.getTime();
}

/**
 * Entidade de Domínio AdoptionFollowup (acompanhamento pós-adoção).
 *
 * Cuida do ciclo de vida dos contatos de pós-adoção:
 * - Primeiro agendamento: 3 meses após a data da adoção;
 * - Agendamentos subsequentes: 6 meses após o contato realizado;
 * - Escalação para visita e encerramento de contatos.
 */
export class AdoptionFollowup {
  private readonly _dogId: Id<"dogs">;
  private readonly _pessoaId: Id<"people">;
  private readonly _occurrenceIdAdocao: Id<"occurrences">;
  private _dataPrevista: number;
  private readonly _sequencia: number;
  private _status: AdoptionFollowupStatus;
  private _tentativas: number;
  private _ultimaTentativaEm?: number;
  private _resultado?: string;
  private _notificadoEm?: number;
  private _ocorrenciaVisitaId?: Id<"occurrences">;

  private constructor(doc: AdoptionFollowupDocument) {
    this._dogId = doc.dog_id;
    this._pessoaId = doc.pessoa_id;
    this._occurrenceIdAdocao = doc.occurrence_id_adocao;
    this._dataPrevista = doc.data_prevista;
    this._sequencia = doc.sequencia;
    this._status = doc.status;
    this._tentativas = doc.tentativas;
    this._ultimaTentativaEm = doc.ultima_tentativa_em;
    this._resultado = doc.resultado;
    this._notificadoEm = doc.notificado_em;
    this._ocorrenciaVisitaId = doc.ocorrencia_visita_id;
  }

  /**
   * Calcula a data prevista para o primeiro acompanhamento (3 meses após a adoção).
   */
  public static firstDueDate(dataAdocao: number): number {
    return addCalendarMonths(dataAdocao, 3);
  }

  /**
   * Calcula a data prevista para o próximo acompanhamento (6 meses após o contato).
   */
  public static nextDueDate(dataContato: number): number {
    return addCalendarMonths(dataContato, 6);
  }

  /** Cria o acompanhamento inicial (sequência 1, 3 meses após a data de adoção). */
  public static createInitial(input: AdoptionFollowupInput): AdoptionFollowup {
    return new AdoptionFollowup({
      dog_id: input.dog_id,
      pessoa_id: input.pessoa_id,
      occurrence_id_adocao: input.occurrence_id_adocao,
      data_prevista: AdoptionFollowup.firstDueDate(input.data_adocao),
      sequencia: 1,
      status: "pendente",
      tentativas: 0,
    });
  }

  /** Reidrata o registro a partir do documento do banco sem revalidar. */
  public static fromDocument(doc: AdoptionFollowupDocument): AdoptionFollowup {
    return new AdoptionFollowup(doc);
  }

  public toDocument(): AdoptionFollowupDocument {
    const document = {
      dog_id: this._dogId,
      pessoa_id: this._pessoaId,
      occurrence_id_adocao: this._occurrenceIdAdocao,
      data_prevista: this._dataPrevista,
      sequencia: this._sequencia,
      status: this._status,
      tentativas: this._tentativas,
      ultima_tentativa_em: this._ultimaTentativaEm,
      resultado: this._resultado,
      notificado_em: this._notificadoEm,
      ocorrencia_visita_id: this._ocorrenciaVisitaId,
    } satisfies Record<keyof AdoptionFollowupDocument, unknown>;
    return document;
  }

  /** Verifica se o acompanhamento está vencido na data informada. */
  public isOverdue(hoje: number): boolean {
    return this._status === "pendente" && hoje >= this._dataPrevista;
  }

  /** Dias de atraso em relação à data prevista (0 se não pendente ou não vencido). */
  public dueDelayInDays(now: number): number {
    if (this._status !== "pendente") {
      return 0;
    }
    return Math.max(0, Math.floor((now - this._dataPrevista) / DAY_IN_MS));
  }

  /** Indica se deve ser escalado para visita automática por estar mais de 7 dias sem resposta. */
  public isEscalated(now: number, escalationDays = ESCALATION_AFTER_DAYS): boolean {
    return now >= this._dataPrevista + escalationDays * DAY_IN_MS;
  }

  /**
   * Registra a tentativa ou sucesso de contato.
   * Recusa se o acompanhamento já estiver encerrado ou se não houver observação.
   */
  public registerContact(args: {
    status: "contatado" | "sem_resposta";
    resultado: string;
    now: number;
    ocorrenciaVisitaId?: Id<"occurrences">;
  }): void {
    if (this._status !== "pendente") {
      throw validationError("Este acompanhamento já foi encerrado.");
    }
    const resultado = args.resultado.trim();
    if (!resultado) {
      throw validationError("Informe a observação do contato.");
    }

    this._status = args.status;
    this._resultado = resultado;
    this._tentativas += 1;
    this._ultimaTentativaEm = args.now;

    if (args.status === "sem_resposta" && args.ocorrenciaVisitaId) {
      this._ocorrenciaVisitaId = args.ocorrenciaVisitaId;
    }
  }

  /** Cria a próxima etapa da sequência (6 meses à frente), mantendo o ciclo. */
  public buildNextFollowup(now: number): AdoptionFollowup {
    return new AdoptionFollowup({
      dog_id: this._dogId,
      pessoa_id: this._pessoaId,
      occurrence_id_adocao: this._occurrenceIdAdocao,
      data_prevista: AdoptionFollowup.nextDueDate(now),
      sequencia: this._sequencia + 1,
      status: "pendente",
      tentativas: 0,
    });
  }

  /** Marca o momento em que a equipe foi notificada sobre a pendência. */
  public markNotified(now: number): void {
    this._notificadoEm = now;
  }

  /** Escala automaticamente para sem resposta vinculando a ocorrência de visita. */
  public markSemRespostaAutomatic(ocorrenciaVisitaId: Id<"occurrences">): void {
    this._status = "sem_resposta";
    this._ocorrenciaVisitaId = ocorrenciaVisitaId;
  }

  public get dogId(): Id<"dogs"> {
    return this._dogId;
  }

  public get pessoaId(): Id<"people"> {
    return this._pessoaId;
  }

  public get occurrenceIdAdocao(): Id<"occurrences"> {
    return this._occurrenceIdAdocao;
  }

  public get dataPrevista(): number {
    return this._dataPrevista;
  }

  public get sequencia(): number {
    return this._sequencia;
  }

  public get status(): AdoptionFollowupStatus {
    return this._status;
  }

  public get tentativas(): number {
    return this._tentativas;
  }

  public get ultimaTentativaEm(): number | undefined {
    return this._ultimaTentativaEm;
  }

  public get resultado(): string | undefined {
    return this._resultado;
  }

  public get notificadoEm(): number | undefined {
    return this._notificadoEm;
  }

  public get ocorrenciaVisitaId(): Id<"occurrences"> | undefined {
    return this._ocorrenciaVisitaId;
  }
}
