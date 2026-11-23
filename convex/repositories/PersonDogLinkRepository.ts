import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { PersonDogLink } from "../domain/entities/PersonDogLink";
import type {
  PersonDogLinkLookup,
  PersonDogLinkRecord,
  PersonDogLinkService,
} from "../domain/services/PersonDogLinkService";
import { validationError } from "../errors";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

function toRecord(document: Doc<"person_dog_history">): PersonDogLinkRecord {
  return {
    id: document._id,
    document,
    link: PersonDogLink.fromDocument(document),
  };
}

/**
 * «repository» Único ponto de acesso ao banco para a tabela `person_dog_history`.
 * Recebe o `db` já escopado pela ONG ativa.
 */
export class PersonDogLinkRepository
  implements PersonDogLinkService, PersonDogLinkLookup
{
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
  ): PersonDogLinkRepository {
    return new PersonDogLinkRepository(context.db, organizationId);
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("Operação de escrita indisponível em contexto de leitura.");
    }
    return this.db;
  }

  async findById(id: Id<"person_dog_history">): Promise<PersonDogLinkRecord | null> {
    const document = await this.db.get("person_dog_history", id);
    if (!document || document.organization_id !== this.organizationId) {
      return null;
    }
    return toRecord(document);
  }

  async getVigente(dogId: Id<"dogs">): Promise<PersonDogLinkRecord | null> {
    const entries = await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (q) =>
        q.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .collect();

    const vigentes = entries.filter((entry) => entry.fim === undefined);
    if (vigentes.length > 1) {
      throw validationError("Mais de um histórico vigente para o mesmo cão.");
    }

    const first = vigentes[0];
    return first ? toRecord(first) : null;
  }

  async listByDog(dogId: Id<"dogs">): Promise<PersonDogLinkRecord[]> {
    const entries = await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (q) =>
        q.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .collect();
    return entries.map(toRecord);
  }

  async listByPessoa(pessoaId: Id<"people">): Promise<PersonDogLinkRecord[]> {
    const entries = await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_pessoa", (q) =>
        q.eq("organization_id", this.organizationId).eq("pessoa_id", pessoaId),
      )
      .collect();
    return entries.map(toRecord);
  }

  async openLink(args: {
    dog_id: Id<"dogs">;
    pessoa_id: Id<"people">;
    inicio: number;
    tipo_inicio: string;
    occurrence_id_inicio?: Id<"occurrences">;
  }): Promise<Id<"person_dog_history">> {
    const vigente = await this.getVigente(args.dog_id);
    if (vigente) {
      throw validationError("Já existe histórico vigente para este cão.");
    }

    const link = PersonDogLink.create(args);
    return await this.save(this.organizationId, link);
  }

  async closeVigente(
    dogId: Id<"dogs">,
    args: {
      fim: number;
      tipo_fim: string;
      occurrence_id_fim?: Id<"occurrences">;
    },
  ): Promise<void> {
    const vigente = await this.getVigente(dogId);
    if (!vigente) {
      return;
    }

    vigente.link.close(args);
    await this.update(vigente.id, vigente.link);
  }

  async save(
    organizationId: Id<"organizations">,
    link: PersonDogLink,
  ): Promise<Id<"person_dog_history">> {
    return await this.writer().insert("person_dog_history", {
      organization_id: organizationId,
      ...link.toDocument(),
    });
  }

  async update(id: Id<"person_dog_history">, link: PersonDogLink): Promise<void> {
    const doc = link.toDocument();
    await this.writer().patch(id, {
      fim: doc.fim,
      tipo_fim: doc.tipo_fim,
      occurrence_id_fim: doc.occurrence_id_fim,
    });
  }
}
