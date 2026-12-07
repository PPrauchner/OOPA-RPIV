import { DomainError, type FieldError, ValidationException } from "../../errors";

/**
 * Elo base da Cadeia de Responsabilidade (Chain of Responsibility) para validações de operações de domínio.
 *
 * Cada elo tem responsabilidade única. `validate` para no primeiro erro encontrado
 * (mantido para compatibilidade com Animais e Pessoas); `validateAll` percorre todos
 * os elos e acumula os erros numa única `ValidationException`.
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
   * Executa todos os elos da cadeia e acumula todas as falhas numa única `ValidationException`.
   */
  public async validateAll(data: T): Promise<void> {
    const errors: FieldError[] = [];
    await this.collectAllErrors(data, errors);
    if (errors.length > 0) {
      throw new ValidationException(errors);
    }
  }

  private async collectAllErrors(data: T, errors: FieldError[]): Promise<void> {
    try {
      await this.handle(data);
    } catch (error) {
      if (error instanceof ValidationException) {
        errors.push(...error.errors);
      } else if (error instanceof DomainError) {
        errors.push({
          field: "general",
          code: error.data.code,
          message: error.data.message,
        });
      } else {
        throw error;
      }
    }
    if (this.nextValidator) {
      await this.nextValidator.collectAllErrors(data, errors);
    }
  }

  /**
   * Implementação da verificação específica do elo concreto.
   * Deve lançar erro (geralmente DomainError/ValidationException) em caso de falha.
   */
  protected abstract handle(data: T): Promise<void> | void;
}
