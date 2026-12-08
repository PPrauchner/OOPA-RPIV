import { describe, expect, it, vi } from "vitest";
import { ServiceAppointmentValidator } from "../../../domain/validation/ServiceAppointmentValidator";

const active = { _id: "service" as never, nome: "Consulta", ativo: true };

describe("ServiceAppointmentValidator", () => {
  it("recusa item inativo sem chamar a próxima regra", async () => {
    const services = { findDocumentById: vi.fn().mockResolvedValue({ ...active, ativo: false }) };
    const supplies = { findDocumentById: vi.fn() };
    const validator = new ServiceAppointmentValidator(services as never, supplies as never);

    await expect(validator.validateServices([{ service_id: "service" as never, quantidade: 1, valor_unitario: 10 }]))
      .rejects.toThrow("está inativo");
    expect(supplies.findDocumentById).not.toHaveBeenCalled();
  });

  it("recusa item repetido", async () => {
    const services = { findDocumentById: vi.fn().mockResolvedValue(active) } as never;
    const validator = new ServiceAppointmentValidator(services, { findDocumentById: vi.fn() } as never);
    await expect(validator.validateServices([
      { service_id: "service" as never, quantidade: 1, valor_unitario: 10 },
      { service_id: "service" as never, quantidade: 1, valor_unitario: 10 },
    ])).rejects.toThrow("Não repita");
  });
});
