import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { Custody } from "../domain/entities/Custody";
import { Dog } from "../domain/entities/Dog";
import type { DogLookup } from "../domain/repositories/DogLookup";
import type { DogWriter } from "../domain/repositories/DogWriter";
import type { Microchip } from "../domain/valueObjects/Microchip";
import { validationError } from "../errors";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/**
 * «repository» Único ponto de acesso ao banco para animais e sua guarda vigente (Agregado Dog).
 *
 * Recebe o `db` do controller e nunca obtém um por conta própria: em módulo
 * com `orgQuery`/`orgMutation`, esse `db` já vem filtrado pela ONG (ADR 0001).
 *
 * `findById` devolve o agregado (o animal com sua guarda vigente).
 * Projeções (`findDocument*` e `list`) devolvem documentos crus para telas de leitura.
 */
export class DogRepository implements DogWriter, DogLookup {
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
  ): DogRepository {
    return new DogRepository(context.db, organizationId);
  }

  async findById(id: Id<"dogs">): Promise<Dog | null> {
    const document = await this.findDocumentById(id);
    if (!document) {
      return null;
    }

    const histories = await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", id),
      )
      .collect();

    const vigentes = histories.filter((entry) => entry.fim === undefined);
    if (vigentes.length > 1) {
      throw validationError("Mais de um histórico vigente para o mesmo cão.");
    }

    const vigenteCustody = vigentes[0] ? Custody.fromDocument(vigentes[0]) : undefined;
    return Dog.fromDocument(document, vigenteCustody);
  }

  /** Projeção: o documento cru do animal, para as telas que mostram os campos de controle. */
  async findDocumentById(id: Id<"dogs">): Promise<Doc<"dogs"> | null> {
    return await this.db.get("dogs", id);
  }

  /** Projeção: o documento cru do animal com este microchip (já normalizado, só dígitos), dentro da ONG. */
  async findDocumentByMicrochip(normalizedMicrochip: string): Promise<Doc<"dogs"> | null> {
    return await this.db
      .query("dogs")
      .withIndex("by_organization_and_microchip", (query) =>
        query
          .eq("organization_id", this.organizationId)
          .eq("microchip", normalizedMicrochip),
      )
      .unique();
  }

  async findIdByMicrochip(microchip: Microchip): Promise<Id<"dogs"> | null> {
    return (await this.findDocumentByMicrochip(microchip.value))?._id ?? null;
  }

  async personExists(id: Id<"people">): Promise<boolean> {
    const person = await this.db.get("people", id);
    return person !== null && person.organization_id === this.organizationId;
  }

  /** Projeção: lista da ONG, do mais recente ao mais antigo, com filtro opcional de situação. */
  async list(
    paginationOpts: PaginationOptions,
    status?: Doc<"dogs">["status_atual"],
  ): Promise<PaginationResult<Doc<"dogs">>> {
    const query = status
      ? this.db
          .query("dogs")
          .withIndex("by_organization_and_status", (builder) =>
            builder.eq("organization_id", this.organizationId).eq("status_atual", status),
          )
      : this.db
          .query("dogs")
          .withIndex("by_organization", (builder) =>
            builder.eq("organization_id", this.organizationId),
          );
    return await query.order("desc").paginate(paginationOpts);
  }

  /** Consulta o histórico completo de guardas do animal por índice. */
  async listCustodyHistoryByDog(dogId: Id<"dogs">): Promise<Doc<"person_dog_history">[]> {
    return await this.db
      .query("person_dog_history")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .collect();
  }

  async save(
    organizationId: Id<"organizations">,
    dog: Dog,
    actorId: Id<"users">,
  ): Promise<Id<"dogs">> {
    const dogId = await this.writer().insert("dogs", {
      organization_id: organizationId,
      ...dog.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });

    const opened = dog.openedCustody ?? dog.vigenteCustody;
    if (opened && !opened.id) {
      const historyId = await this.writer().insert("person_dog_history", {
        organization_id: organizationId,
        dog_id: dogId,
        pessoa_id: opened.pessoaId,
        inicio: opened.inicio,
        tipo_inicio: opened.tipoInicio,
        occurrence_id_inicio: opened.occurrenceIdInicio,
      });
      opened.attachId(historyId);
    }

    return dogId;
  }

  async update(dog: Dog, actorId?: Id<"users">): Promise<void> {
    const dogId = this.storedId(dog);
    await this.writer().patch("dogs", dogId, {
      ...dog.toDocument(),
      atualizado_em: Date.now(),
      ...(actorId ? { atualizado_por: actorId } : {}),
    });

    await this.persistCustodyChanges(dog, dogId);
  }

  async updateStatus(dog: Dog, actorId?: Id<"users">): Promise<void> {
    const dogId = this.storedId(dog);
    await this.writer().patch("dogs", dogId, {
      status_atual: dog.statusAtual,
      pessoa_atual_id: dog.pessoaAtualId,
      atualizado_em: Date.now(),
      ...(actorId ? { atualizado_por: actorId } : {}),
    });

    await this.persistCustodyChanges(dog, dogId);
  }

  private async persistCustodyChanges(dog: Dog, dogId: Id<"dogs">): Promise<void> {
    const closed = dog.closedCustody;
    if (closed?.id) {
      await this.writer().patch("person_dog_history", closed.id, {
        fim: closed.fim,
        tipo_fim: closed.tipoFim,
        occurrence_id_fim: closed.occurrenceIdFim,
      });
    }

    const opened = dog.openedCustody;
    if (opened && !opened.id) {
      const historyId = await this.writer().insert("person_dog_history", {
        organization_id: this.organizationId,
        dog_id: dogId,
        pessoa_id: opened.pessoaId,
        inicio: opened.inicio,
        tipo_inicio: opened.tipoInicio,
        occurrence_id_inicio: opened.occurrenceIdInicio,
      });
      opened.attachId(historyId);
    }
  }

  private storedId(dog: Dog): Id<"dogs"> {
    if (!dog.id) {
      throw new Error("DogRepository recebeu um animal que nunca foi gravado.");
    }
    return dog.id;
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("DogRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
