import { describe, expect, it } from "vitest";
import { AppointmentItem } from "../../../domain/valueObjects/AppointmentItem";
import { Money } from "../../../domain/valueObjects/Money";
import { VitalSigns } from "../../../domain/valueObjects/VitalSigns";

describe("objetos de valor veterinários", () => {
  it("arredonda dinheiro e calcula subtotal do item", () => {
    const item = new AppointmentItem({ id: "service" as never, quantidade: 2, valorUnitario: 10.125 });
    expect(item.subtotal().value).toBe(20.26);
    expect(Money.create(1.005).value).toBe(1.01);
  });

  it("recusa sinais vitais inválidos", () => {
    expect(() => new VitalSigns(0)).toThrow("O peso deve ser maior que zero.");
    expect(() => new VitalSigns(undefined, -1)).toThrow("A temperatura deve ser maior que zero.");
  });
});
