import type { Id } from "../../_generated/dataModel";
import { conflict } from "../../errors";
import type { Bairro } from "../entities/Bairro";
import type { BairroNameLookup, BairroService } from "../services/BairroService";

export class BairroValidator implements BairroService {
  private readonly bairros: BairroNameLookup;
  private readonly next: BairroService;

  constructor(bairros: BairroNameLookup, next: BairroService) {
    this.bairros = bairros;
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    bairro: Bairro,
  ): Promise<Id<"bairros">> {
    const existingId = await this.bairros.findIdByName(organizationId, bairro.nome);
    if (existingId) {
      throw conflict("Já existe um bairro com este nome.");
    }
    return await this.next.save(organizationId, bairro);
  }

  async update(id: Id<"bairros">, bairro: Bairro): Promise<void> {
    await this.next.update(id, bairro);
  }
}
