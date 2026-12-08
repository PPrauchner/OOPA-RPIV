import type { Id } from "../../_generated/dataModel";
import { validationError, notFound } from "../../errors";
import type { ServiceItemLookup } from "../repositories/ServiceItemLookup";
import type { SupplyLookup } from "../repositories/SupplyLookup";

type ServiceLine = { service_id: Id<"services">; quantidade: number; valor_unitario: number };
type SupplyLine = { supply_id: Id<"supplies">; quantidade: number; valor_unitario: number };

export class ServiceAppointmentValidator {
  private readonly services: ServiceItemLookup;
  private readonly supplies: SupplyLookup;

  public constructor(services: ServiceItemLookup, supplies: SupplyLookup) {
    this.services = services;
    this.supplies = supplies;
  }

  public async validateServiceLines(lines: ServiceLine) {
    return this.validateLines([lines], "service");
  }

  public async validateServices(lines: ServiceLine[]) {
    return this.validateLines(lines, "service");
  }

  public async validateSupplies(lines: SupplyLine[]) {
    return this.validateLines(lines, "supply");
  }

  private async validateLines(lines: Array<ServiceLine | SupplyLine>, kind: "service" | "supply") {
    const ids = new Set<string>();
    return Promise.all(lines.map(async (line) => {
      if (!Number.isFinite(line.quantidade) || line.quantidade <= 0) {
        throw validationError("A quantidade deve ser maior que zero.");
      }
      if (!Number.isFinite(line.valor_unitario) || line.valor_unitario < 0) {
        throw validationError("Os valores devem ser números maiores ou iguais a zero.");
      }
      const id = "service_id" in line ? line.service_id : line.supply_id;
      if (ids.has(id)) {
        throw validationError(kind === "service" ? "Não repita o mesmo serviço no atendimento." : "Não repita o mesmo insumo no atendimento.");
      }
      ids.add(id);
      const item = kind === "service" && "service_id" in line
        ? await this.services.findDocumentById(line.service_id)
        : "supply_id" in line
          ? await this.supplies.findDocumentById(line.supply_id)
          : null;
      if (!item) throw notFound(kind === "service" ? "Serviço" : "Insumo");
      if (!item.ativo) throw validationError(`${kind === "service" ? "O serviço" : "O insumo"} "${item.nome}" está inativo.`);
      return { line, item };
    }));
  }
}
