import { DomainError, validationError } from "../../errors";

type RecordedError = {
  message: string;
  original?: Error;
};

/**
 * Acumulador de falhas de validação (Padrão Notification — Martin Fowler).
 *
 * Em vez de interromper o método no primeiro `throw`, permite varrer todas as
 * regras de validação em um único bloco e lançar uma única exceção ao final
 * caso existam falhas.
 */
export class ValidationNotification {
  private readonly errors: RecordedError[] = [];

  /** Registra uma falha de validação com a mensagem informada. */
  public add(message: string): void {
    this.errors.push({ message });
  }

  /** Registra a mensagem caso a condição de falha seja verdadeira. */
  public addIf(condition: boolean, message: string): void {
    if (condition) {
      this.add(message);
    }
  }

  /** Registra uma exceção capturada durante a varredura de validações. */
  public addError(error: unknown): void {
    if (error instanceof DomainError) {
      this.errors.push({ message: error.data.message, original: error });
      return;
    }
    if (error instanceof Error) {
      this.errors.push({ message: error.message, original: error });
      return;
    }
    this.errors.push({ message: String(error) });
  }

  public hasErrors(): boolean {
    return this.errors.length > 0;
  }

  public messages(): string[] {
    return this.errors.map((entry) => entry.message);
  }

  /**
   * Lança uma única exceção se houver falhas acumuladas:
   * - 1 falha vinda de uma exceção original (ex.: `UPLOAD_REJECTED`): preserva
   *   a exceção original;
   * - 1 ou mais falhas de validação: lança um único `DomainError`
   *   (`VALIDATION_ERROR`) reunindo todas as mensagens encontradas.
   */
  public throwIfHasErrors(): void {
    if (this.errors.length === 0) {
      return;
    }
    if (this.errors.length === 1 && this.errors[0]?.original) {
      throw this.errors[0].original;
    }
    throw validationError(this.messages().join(" "));
  }
}
