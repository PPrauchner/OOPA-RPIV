import type { Id } from "../../_generated/dataModel";
import type { Person } from "../entities/Person";
import type { Cpf } from "../valueObjects/Cpf";
import type { Rg } from "../valueObjects/Rg";

export interface PersonService {
  save(
    organizationId: Id<"organizations">,
    person: Person,
    actorId: Id<"users">,
  ): Promise<Id<"people">>;
  update(id: Id<"people">, person: Person, actorId: Id<"users">): Promise<void>;
}

/** Consultas usadas pelas regras de unicidade, sempre limitadas à ONG ativa. */
export interface PersonLookup {
  findIdByCpf: (cpf: Cpf) => Promise<Id<"people"> | null>;
  findIdByRg: (rg: Rg) => Promise<Id<"people"> | null>;
}
