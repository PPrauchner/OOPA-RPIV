import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { Dog } from "../domain/entities/Dog";
import type { DogLookup } from "../domain/repositories/DogLookup";
import type { DogWriter } from "../domain/repositories/DogWriter";
import type { Microchip } from "../domain/valueObjects/Microchip";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/**
 * «repository» Único ponto de acesso ao banco para animais.
 *
 * Recebe o `db` do controller e nunca obtém um por conta própria: em módulo
 * com `orgQuery`/`orgMutation`, esse `db` já vem filtrado pela ONG (ADR 0001).
 *
 * `findById` devolve a entidade, para quem vai alterá-la. Quem só mostra o
 * animal numa tela e precisa dos campos de controle (`criado_em`,
 * `criado_por`...) usa as projeções `findDocument*` e `list`, que devolvem o
 * documento cru.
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
    return document ? Dog.fromDocument(document) : null;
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

  /** Há ocorrência grave do animal a partir de `cutoff`? */
  async hasGraveOccurrenceSince(dogId: Id<"dogs">, cutoff: number): Promise<boolean> {
    const occurrences = await this.db
      .query("occurrences")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .collect();

    return occurrences.some(
      (occurrence) =>
        occurrence.gravidade === "alta" && occurrence.data_ocorrencia >= cutoff,
    );
  }

  async save(
    organizationId: Id<"organizations">,
    dog: Dog,
    actorId: Id<"users">,
  ): Promise<Id<"dogs">> {
    return await this.writer().insert("dogs", {
      organization_id: organizationId,
      ...dog.toDocument(),
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  async update(dog: Dog, actorId: Id<"users">): Promise<void> {
    await this.writer().patch("dogs", this.storedId(dog), {
      ...dog.toDocument(),
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
  }

  async updateStatus(dog: Dog, actorId: Id<"users">): Promise<void> {
    await this.writer().patch("dogs", this.storedId(dog), {
      status_atual: dog.statusAtual,
      atualizado_em: Date.now(),
      atualizado_por: actorId,
    });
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
