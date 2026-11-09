export abstract class DataValidator<T> {
  private nextValidator: DataValidator<T> | undefined;

  setNext(nextValidator: DataValidator<T>): DataValidator<T> {
    this.nextValidator = nextValidator;
    return nextValidator;
  }

  async validate(input: T): Promise<void> {
    await this.validateCurrent(input);
    if (this.nextValidator) {
      await this.nextValidator.validate(input);
    }
  }

  protected abstract validateCurrent(input: T): Promise<void>;
}
