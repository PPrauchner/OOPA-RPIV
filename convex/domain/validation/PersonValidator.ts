import type { Id } from "../../_generated/dataModel";
import type { Person } from "../entities/Person";
import type { BairroLookup } from "../repositories/BairroLookup";
import { personDataValidator, type PersonRulesInput } from "./personDataValidator";
import type { DataValidator } from "./DataValidator";
import type { PersonLookup, PersonService } from "../services/PersonService";

export class PersonValidator implements PersonService {
  private readonly rules: DataValidator<PersonRulesInput>;
  private readonly next: PersonService;

  constructor(
    lookups: { people: PersonLookup; bairros: BairroLookup },
    next: PersonService,
  ) {
    this.rules = personDataValidator(lookups.people, lookups.bairros);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    person: Person,
    actorId: Id<"users">,
  ): Promise<Id<"people">> {
    await this.rules.validate({ person });
    return await this.next.save(organizationId, person, actorId);
  }

  async update(id: Id<"people">, person: Person, actorId: Id<"users">): Promise<void> {
    await this.rules.validate({ person, ownId: id });
    await this.next.update(id, person, actorId);
  }
}
