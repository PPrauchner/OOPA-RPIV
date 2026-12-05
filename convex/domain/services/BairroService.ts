import type { Id } from "../../_generated/dataModel";
import type { Bairro } from "../entities/Bairro";

export interface BairroService {
  save(organizationId: Id<"organizations">, bairro: Bairro): Promise<Id<"bairros">>;
  update(id: Id<"bairros">, bairro: Bairro): Promise<void>;
}

export interface BairroNameLookup {
  findIdByName(
    organizationId: Id<"organizations">,
    nome: string,
  ): Promise<Id<"bairros"> | null>;
}
