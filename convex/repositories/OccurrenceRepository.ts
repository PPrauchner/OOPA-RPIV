import type { PaginationOptions, PaginationResult } from "convex/server";

import type { Doc, Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { Occurrence, type PersonSnapshot } from "../domain/entities/Occurrence";
import { OccurrencePhoto } from "../domain/entities/OccurrencePhoto";
import type { OccurrenceLookup } from "../domain/repositories/OccurrenceLookup";
import type { OccurrenceWriter } from "../domain/repositories/OccurrenceWriter";

type DatabaseContext = Pick<QueryCtx | MutationCtx, "db">;

/** Filtros da lista geral que escolhem o índice de leitura. */
export type OccurrenceListFilters = {
  from?: number;
  to?: number;
  bairroId?: Id<"bairros">;
  gravidade?: Doc<"occurrences">["gravidade"];
};

/**
 * Fotografia da pessoa no momento da ocorrência, com o nome do bairro.
 * Quando o repository de pessoas existir (#150), a leitura passa para ele.
 */
export async function readPersonSnapshot(
  db: DatabaseReader,
  pessoaId: Id<"people">,
): Promise<PersonSnapshot | null> {
  const pessoa = await db.get("people", pessoaId);
  if (!pessoa) {
    return null;
  }

  const bairro = pessoa.bairro_id ? await db.get("bairros", pessoa.bairro_id) : null;

  return {
    nome_completo: pessoa.nome_completo,
    cpf: pessoa.cpf,
    rg: pessoa.rg,
    telefone: pessoa.telefone,
    email: pessoa.email,
    endereco_logradouro: pessoa.endereco_logradouro,
    endereco_numero: pessoa.endereco_numero,
    endereco_complemento: pessoa.endereco_complemento,
    endereco_cep: pessoa.endereco_cep,
    bairro_id: pessoa.bairro_id,
    bairro_nome: bairro?.nome,
    data_nascimento: pessoa.data_nascimento,
    observacoes: pessoa.observacoes,
  };
}

/**
 * «repository» Único ponto de acesso ao banco para o agregado Occurrence
 * (a ocorrência e as fotos dela).
 *
 * Recebe o `db` do controller e nunca obtém um por conta própria (ADR 0001).
 * `findById` devolve o agregado; as projeções (`findDocumentById` e `list*`)
 * devolvem documentos crus para as telas de leitura.
 */
export class OccurrenceRepository implements OccurrenceWriter, OccurrenceLookup {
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
  ): OccurrenceRepository {
    return new OccurrenceRepository(context.db, organizationId);
  }

  async findById(id: Id<"occurrences">): Promise<Occurrence | null> {
    const document = await this.findDocumentById(id);
    if (!document) {
      return null;
    }
    const photos = await this.listPhotos(id);
    return Occurrence.fromDocument(
      document,
      photos.map((photo) => OccurrencePhoto.fromDocument(photo)),
    );
  }

  async findDocumentById(id: Id<"occurrences">): Promise<Doc<"occurrences"> | null> {
    const document = await this.db.get("occurrences", id);
    return document?.organization_id === this.organizationId ? document : null;
  }

  async listPhotos(occurrenceId: Id<"occurrences">): Promise<Doc<"occurrence_photos">[]> {
    return await this.db
      .query("occurrence_photos")
      .withIndex("by_organization_and_occurrence", (query) =>
        query.eq("organization_id", this.organizationId).eq("occurrence_id", occurrenceId),
      )
      .collect();
  }

  /** As 20 retificações mais recentes de uma ocorrência. */
  async listRectifications(originalId: Id<"occurrences">): Promise<Doc<"occurrences">[]> {
    return await this.db
      .query("occurrences")
      .withIndex("by_organization_and_original", (query) =>
        query.eq("organization_id", this.organizationId).eq("original_id", originalId),
      )
      .order("desc")
      .take(20);
  }

  async listByDog(
    dogId: Id<"dogs">,
    paginationOpts: PaginationOptions,
  ): Promise<PaginationResult<Doc<"occurrences">>> {
    return await this.db
      .query("occurrences")
      .withIndex("by_organization_and_dog", (query) =>
        query.eq("organization_id", this.organizationId).eq("dog_id", dogId),
      )
      .order("desc")
      .paginate(paginationOpts);
  }

  async listByPerson(pessoaId: Id<"people">): Promise<Doc<"occurrences">[]> {
    return await this.db
      .query("occurrences")
      .withIndex("by_organization_and_pessoa", (query) =>
        query.eq("organization_id", this.organizationId).eq("pessoa_id", pessoaId),
      )
      .order("desc")
      .collect();
  }

  /**
   * Lista da ONG, da mais recente para a mais antiga. O período tem prioridade
   * sobre o bairro, e o bairro sobre a gravidade, na escolha do índice; o que o
   * índice não cobre é filtrado por quem chama.
   */
  async list(
    filters: OccurrenceListFilters,
    paginationOpts: PaginationOptions,
  ): Promise<PaginationResult<Doc<"occurrences">>> {
    const { from, to, bairroId, gravidade } = filters;
    const organizationId = this.organizationId;
    const table = this.db.query("occurrences");

    const query =
      from !== undefined || to !== undefined
        ? table.withIndex("by_organization_and_date", (scope) => {
            const builder = scope.eq("organization_id", organizationId);
            if (from !== undefined && to !== undefined) {
              return builder.gte("data_ocorrencia", from).lte("data_ocorrencia", to);
            }
            if (from !== undefined) {
              return builder.gte("data_ocorrencia", from);
            }
            return builder.lte("data_ocorrencia", to!);
          })
        : bairroId !== undefined
          ? table.withIndex("by_organization_and_bairro", (builder) =>
              builder.eq("organization_id", organizationId).eq("bairro_id", bairroId),
            )
          : gravidade !== undefined
            ? table.withIndex("by_organization_and_gravity", (builder) =>
                builder.eq("organization_id", organizationId).eq("gravidade", gravidade),
              )
            : table.withIndex("by_organization_and_date", (builder) =>
                builder.eq("organization_id", organizationId),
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

  async findPersonSnapshot(pessoaId: Id<"people">): Promise<PersonSnapshot | null> {
    return await readPersonSnapshot(this.db, pessoaId);
  }

  async dogExists(id: Id<"dogs">): Promise<boolean> {
    const dog = await this.db.get("dogs", id);
    return dog !== null && dog.organization_id === this.organizationId;
  }

  async personExists(id: Id<"people">): Promise<boolean> {
    const person = await this.db.get("people", id);
    return person !== null && person.organization_id === this.organizationId;
  }

  async save(
    organizationId: Id<"organizations">,
    occurrence: Occurrence,
    actorId: Id<"users">,
  ): Promise<Id<"occurrences">> {
    const now = Date.now();
    const occurrenceId = await this.writer().insert("occurrences", {
      organization_id: organizationId,
      ...occurrence.toDocument(),
      registrado_por: actorId,
      criado_em: now,
    });

    for (const photo of occurrence.photos) {
      await this.writer().insert("occurrence_photos", {
        organization_id: organizationId,
        occurrence_id: occurrenceId,
        ...photo.toDocument(),
        criado_em: now,
        criado_por: actorId,
      });
    }

    return occurrenceId;
  }

  private writer(): DatabaseWriter {
    if (!("insert" in this.db)) {
      throw new Error("OccurrenceRepository aberto só para leitura: quem chamou é uma query.");
    }
    return this.db;
  }
}
