import { describe, expect, it } from "vitest";
import { AppointmentItem } from "../../../domain/valueObjects/AppointmentItem";
import { ServiceAppointment } from "../../../domain/entities/ServiceAppointment";

const id = "id" as never;

function appointment() {
  return new ServiceAppointment({
    dogId: id,
    veterinarioUserId: id,
    tipoAtendimento: "consulta",
    dataAtendimento: Date.now(),
    historico: "Exame",
    servicos: [new AppointmentItem({ id, quantidade: 1, valorUnitario: 100 })],
    insumos: [new AppointmentItem({ id, quantidade: 2, valorUnitario: 10 })],
    descontoValor: 20,
  });
}

describe("ServiceAppointment", () => {
  it("calcula serviços + insumos - desconto", () => {
    expect(appointment().total().value).toBe(100);
  });

  it("recusa concluir atendimento cancelado e cancelar realizado", () => {
    const cancelled = appointment();
    cancelled.cancel();
    expect(() => cancelled.complete()).toThrow("não pode ser concluído");

    const completed = appointment();
    completed.complete();
    expect(() => completed.cancel()).toThrow("não pode ser cancelado");
  });
});
