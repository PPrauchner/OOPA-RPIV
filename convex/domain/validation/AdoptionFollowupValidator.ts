import type { Doc, Id } from "../../_generated/dataModel";
import { notFound, validationError } from "../../errors";
import type { AdoptionFollowup } from "../entities/AdoptionFollowup";
import type {
  AdoptionFollowupLookup,
  AdoptionFollowupService,
  RegisterContactInput,
} from "../services/AdoptionFollowupService";

/**
 * «validator» Elo da cadeia de validação de acompanhamentos pós-adoção.
 *
 * Garante que apenas acompanhamentos pendentes recebam contato e que a
 * observação seja fornecida.
 */
export class AdoptionFollowupValidator implements AdoptionFollowupService {
  private readonly lookup: AdoptionFollowupLookup;
  private readonly next: AdoptionFollowupService;

  constructor(lookup: AdoptionFollowupLookup, next: AdoptionFollowupService) {
    this.lookup = lookup;
    this.next = next;
  }

  async registerContact(actor: Doc<"users">, input: RegisterContactInput): Promise<null> {
    const record = await this.lookup.findById(input.followupId);
    if (!record) {
      throw notFound("Acompanhamento pós-adoção");
    }

    if (record.followup.status !== "pendente") {
      throw validationError("Este acompanhamento já foi encerrado.");
    }

    const resultado = input.resultado.trim();
    if (!resultado) {
      throw validationError("Informe a observação do contato.");
    }

    return await this.next.registerContact(actor, input);
  }

  async save(
    organizationId: Id<"organizations">,
    followup: AdoptionFollowup,
    actorId?: Id<"users">,
  ): Promise<Id<"adoption_followups">> {
    return await this.next.save(organizationId, followup, actorId);
  }

  async update(
    id: Id<"adoption_followups">,
    followup: AdoptionFollowup,
    actorId?: Id<"users">,
  ): Promise<void> {
    await this.next.update(id, followup, actorId);
  }
}
