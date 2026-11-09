/**
 * Elo base da Cadeia de Responsabilidade (Chain of Responsibility) para validações de operações de domínio.
 *
 * Cada elo tem responsabilidade única. A cadeia para no primeiro erro encontrado,
 * lançando o erro de domínio correspondente (DomainError) e evitando consultas
 * custosas ao banco quando regras mais baratas (como presença e formato) falharem.
 */
export abstract class DataValidator<T> {
  private nextValidator: DataValidator<T> | null = null;

  /**
   * Define o próximo elo da cadeia e devolve o próximo, permitindo encadeamento fluente:
   * `primeiro.setNext(segundo).setNext(terceiro)`
   */
  public setNext(next: DataValidator<T>): DataValidator<T> {
    this.nextValidator = next;
    return next;
  }

  /**
   * Executa a validação deste elo e, se passar, delega recursivamente para o próximo.
   */
  public async validate(data: T): Promise<void> {
    await this.handle(data);
    if (this.nextValidator) {
      await this.nextValidator.validate(data);
    }
  }

  /**
   * Implementação da verificação específica do elo concreto.
   * Deve lançar erro (geralmente DomainError) em caso de falha.
   */
  protected abstract handle(data: T): Promise<void> | void;
}
