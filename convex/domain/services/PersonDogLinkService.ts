import type { Doc, Id } from "../../_generated/dataModel";
import type { PersonDogLink } from "../entities/PersonDogLink";

export type PersonDogLinkRecord = {
  id: Id<"person_dog_history">;
  document: Doc<"person_dog_history">;
  link: PersonDogLink;
};

/**
 * «service» Contrato comum da cadeia de escrita de vínculos pessoa ↔ cão.
 */
export interface PersonDogLinkService {
  save(organizationId: Id<"organizations">, link: PersonDogLink): Promise<Id<"person_dog_history">>;
  update(id: Id<"person_dog_history">, link: PersonDogLink): Promise<void>;
}

export interface PersonDogLinkLookup {
  getVigente(dogId: Id<"dogs">): Promise<PersonDogLinkRecord | null>;
  listByDog(dogId: Id<"dogs">): Promise<PersonDogLinkRecord[]>;
  listByPessoa(pessoaId: Id<"people">): Promise<PersonDogLinkRecord[]>;
}
