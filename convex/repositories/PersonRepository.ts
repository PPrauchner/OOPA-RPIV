import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { Person } from "../domain/entities/Person";
import type { Cpf } from "../domain/valueObjects/Cpf";
import type { Rg } from "../domain/valueObjects/Rg";
import type { PersonLookup, PersonService } from "../domain/services/PersonService";

export type PersonRecord = {
  id: Id<"people">;
  document: Doc<"people">;
  person: Person;
};

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

function toRecord(document: Doc<"people">): PersonRecord {
  return {
    id: document._id,
    document,
    person: Person.fromDocument(document),
  };
}

export class PersonRepository implements PersonService, PersonLookup {
  private readonly db: DatabaseReader | DatabaseWriter;
  private readonly organizationId: Id<"organizations">;

  constructor(
    db: DatabaseReader | DatabaseWriter,
    organizationId: Id<"organizations">,
  ) {
    this.db = db;
    this.organizationId = organizationId;
  }

  public static fromContext(
    context: DatabaseContext,
    organizationId: Id<"organizations">,
  ): PersonRepository {
    return new PersonRepository(context.db, organizationId);
  }

  async findById(id: Id<"people">): Promise<PersonRecord | null> {
    const document = await this.db.get("people", id);
    return document ? toRecord(document) : null;
  }

  async findByCpf(cpf: Cpf): Promise<PersonRecord | null> {
    const document = await this.db
      .query("people")
      .withIndex("by_organization_and_cpf", (query) =>
        query.eq("organization_id", this.organizationId).eq("cpf", cpf.value),
      )
      .unique();
    return document ? toRecord(document) : null;
  }

  async findByRg(rg: Rg): Promise<PersonRecord | null> {
    const document = await this.db
      .query("people")
      .withIndex("by_organization_and_rg", (query) =>
        query.eq("organization_id", this.organizationId).eq("rg", rg.value),
      )
      .unique();
    return document ? toRecord(document) : null;
  }

  async findIdByCpf(cpf: Cpf): Promise<Id<"people"> | null> {
    return (await this.findByCpf(cpf))?.id ?? null;
  }

  async findIdByRg(rg: Rg): Promise<Id<"people"> | null> {
    return (await this.findByRg(rg))?.id ?? null;
  }

  async list(
    paginationOpts: PaginationOptions,
    bairroId?: Id<"bairros">,
  ): Promise<PaginationResult<Doc<"people">>> {
    const query = bairroId
      ? this.db
          .query("people")
          .withIndex("by_organization_and_bairro", (builder) =>
            builder
              .eq("organization_id", this.organizationId)
              .eq("bairro_id", bairroId),
          )
      : this.db
          .query("people")
          .withIndex("by_organization", (builder) =>
            builder.eq("organization_id", this.organizationId),
          );
    return await query.order("desc").paginate(paginationOpts);
  }

  async listCurrentDogs(personId: Id<"people">): Promise<Doc<"dogs">[]> {
    return await this.db
      .query("dogs")
      .withIndex("by_organization_and_pessoa", (query) =>
        query
          .eq("organization_id", this.organizationId)
          .eq("pessoa_atual_id", personId),
      )
      .collect();
  }

  async listHistoryByPerson(
    personId: Id<"people">,
  ): Promise<Doc<"person_dog_history">[]> {
    return await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_pessoa", (query) =>
        query.eq("organization_id", this.organizationId).eq("pessoa_id", personId),
      )
      .collect();
  }

  async listHistoryByDog(dogId: Id<"dogs">): Promise<Doc<"person_dog_history">[]> {
    return await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .order("desc")
      .take(100);
  }

  async findDog(id: Id<"dogs">): Promise<Doc<"dogs"> | null> {
    return await this.db.get("dogs", id);
  }

  async listAttributableOccurrences(
    personId: Id<"people">,
  ): Promise<Doc<"occurrences">[]> {
    const occurrences = await this.db
      .query("occurrences")
      .withIndex("by_organization_and_pessoa", (query) =>
        query.eq("organization_id", this.organizationId).eq("pessoa_id", personId),
      )
      .collect();
    return occurrences.filter((occurrence) => occurrence.atribuivel_a_pessoa);
  }

  async save(
    organizationId: Id<"organizations">,
    person: Person,
    actorId: Id<"users">,
  ): Promise<Id<"people">> {
    return await this.writer().insert("people", {
      organization_id: organizationId,
      ...person.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  async update(id: Id<"people">, person: Person, actorId: Id<"users">): Promise<void> {
    await this.writer().patch(id, {
      ...person.toDocument(),
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error(
        "PersonRepository aberto só para leitura: quem chamou é uma query.",
      );
    }
    return this.db;
  }
}
