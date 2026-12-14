import type { Doc, Id } from "../../_generated/dataModel";
import type { AdoptionFollowup } from "../entities/AdoptionFollowup";

export type AdoptionFollowupRecord = {
  id: Id<"adoption_followups">;
  document: Doc<"adoption_followups">;
  followup: AdoptionFollowup;
};

export interface RegisterContactInput {
  followupId: Id<"adoption_followups">;
  status: "contatado" | "sem_resposta";
  resultado: string;
}

/**
 * «service» Contrato comum da cadeia de escrita de acompanhamentos pós-adoção.
 */
export interface AdoptionFollowupService {
  registerContact(actor: Doc<"users">, input: RegisterContactInput): Promise<null>;
  save(
    organizationId: Id<"organizations">,
    followup: AdoptionFollowup,
    actorId?: Id<"users">,
  ): Promise<Id<"adoption_followups">>;
  update(
    id: Id<"adoption_followups">,
    followup: AdoptionFollowup,
    actorId?: Id<"users">,
  ): Promise<void>;
}

export interface AdoptionFollowupLookup {
  findById(id: Id<"adoption_followups">): Promise<AdoptionFollowupRecord | null>;
}
