import type { Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { Money } from "./Money";

export type AppointmentItemProps = {
  id: Id<"services"> | Id<"supplies">;
  quantidade: number;
  valorUnitario: number;
};

export class AppointmentItem {
  public readonly id: Id<"services"> | Id<"supplies">;
  public readonly quantidade: number;
  public readonly valorUnitario: Money;

  public constructor(props: AppointmentItemProps) {
    if (!Number.isFinite(props.quantidade) || props.quantidade <= 0) {
      throw validationError("A quantidade deve ser maior que zero.");
    }
    this.id = props.id;
    this.quantidade = props.quantidade;
    this.valorUnitario = Money.create(props.valorUnitario);
  }

  public subtotal(): Money {
    return this.valorUnitario.multiply(this.quantidade);
  }
}
