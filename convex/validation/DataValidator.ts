/**
 * Elo da Cadeia de Responsabilidade de validação.
 *
 * Cada regra de uma operação é um elo concreto, com responsabilidade única. O
 * elo verifica a entrada e, se ela passar, entrega ao próximo. O primeiro elo
 * que falhar lança o `DomainError` da regra e a cadeia para ali: os elos
 * seguintes não rodam, e o banco não é consultado com entrada já inválida.
 *
 * A ordem é explícita na montagem de cada cadeia (`<entidade>DataValidator`):
 * presença, depois formato (delegado aos objetos de valor), depois regras que
 * consultam o banco.
 */
export abstract class DataValidator<T> {
  private next: DataValidator<T> | null = null;

  /** Devolve o próximo elo, para montar a cadeia encadeando `setNext`. */
  setNext(next: DataValidator<T>): DataValidator<T> {
    this.next = next;
    return next;
  }

  async validate(input: T): Promise<void> {
    await this.check(input);
    if (this.next) {
      await this.next.validate(input);
    }
  }

  /** A verificação deste elo: lança se a entrada não passa. */
  protected abstract check(input: T): void | Promise<void>;
}

/** Monta a cadeia na ordem dada e devolve o primeiro elo. */
export function chain<T>(first: DataValidator<T>, ...rest: DataValidator<T>[]): DataValidator<T> {
  rest.reduce<DataValidator<T>>((current, next) => current.setNext(next), first);
  return first;
}
