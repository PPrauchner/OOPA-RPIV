import type { Doc, Id } from "../../_generated/dataModel";

export interface CreateAdoptionInput {
  dogId: Id<"dogs">;
  personId: Id<"people">;
  data_adocao: number;
  numero_termo_adocao: string;
  responsavel_ong_user_id: Id<"users">;
  condicoes_adocao: string;
  observacoes_adocao?: string;
  confirmou_documentos: boolean;
  confirmou_orientacoes: boolean;
  termo_adocao_storage_id?: Id<"_storage">;
  descricao?: string;
  photo_storage_ids?: Id<"_storage">[];
}

export interface ReturnToOngInput {
  dogId: Id<"dogs">;
  descricao: string;
  data_ocorrencia?: number;
  photo_storage_ids: Id<"_storage">[];
}

export interface TransferTutorInput {
  dogId: Id<"dogs">;
  newPersonId: Id<"people">;
  descricao: string;
  data_ocorrencia?: number;
  photo_storage_ids?: Id<"_storage">[];
}

/**
 * «service» Contrato comum da cadeia de escrita de adoções e alterações de tutela.
 */
export interface AdoptionService {
  create(actor: Doc<"users">, input: CreateAdoptionInput): Promise<Id<"occurrences">>;
  returnToOng(actor: Doc<"users">, input: ReturnToOngInput): Promise<Id<"occurrences">>;
  transferTutor(actor: Doc<"users">, input: TransferTutorInput): Promise<Id<"occurrences">>;
}

/** Consultas necessárias para validações de contexto em adoção. */
export interface AdoptionLookup {
  getDog(dogId: Id<"dogs">): Promise<Doc<"dogs"> | null>;
  getPerson(personId: Id<"people">): Promise<Doc<"people"> | null>;
  getResponsavel(userId: Id<"users">): Promise<Doc<"users"> | null>;
  isResponsavelActiveMember(user: Doc<"users">): Promise<boolean>;
  validatePdfStorage(storageId: Id<"_storage">): Promise<void>;
}
