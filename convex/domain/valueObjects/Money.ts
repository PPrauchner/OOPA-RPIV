import { validationError } from "../../errors";

export class Money {
  public readonly value: number;

  private constructor(value: number) { this.value = value; }

  public static create(value: number): Money {
    if (!Number.isFinite(value) || value < 0) {
      throw validationError("Os valores devem ser números maiores ou iguais a zero.");
    }
    return new Money(Money.round(value));
  }

  public add(other: Money): Money {
    return Money.create(this.value + other.value);
  }

  public subtract(other: Money): Money {
    return Money.create(Math.max(0, this.value - other.value));
  }

  public multiply(quantity: number): Money {
    if (!Number.isFinite(quantity) || quantity < 0) {
      throw validationError("A quantidade deve ser maior ou igual a zero.");
    }
    return Money.create(this.value * quantity);
  }

  private static round(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }
}
