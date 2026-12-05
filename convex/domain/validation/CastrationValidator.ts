import type { Id } from "../../_generated/dataModel";
import type { CastrationRequest } from "../entities/CastrationRequest";
import type { CastrationLookup, CastrationService } from "../services/CastrationService";
import type { DataValidator } from "./DataValidator";
import { castrationDataValidator, type CastrationRulesInput } from "./castrationDataValidator";

/**
 * «validator» Elo da cadeia de escrita da solicitação de castração.
 *
 * A regra de situação mora na entidade `CastrationRequest`. Este elo confere
 * as referências (pessoa e animal existem na ONG) e, se passar, entrega ao
 * próximo elo — em produção, o `CastrationRepository`.
 */
export class CastrationValidator implements CastrationService {
  private readonly createRules: DataValidator<CastrationRulesInput>;
  private readonly updateRules: DataValidator<CastrationRulesInput>;
  private readonly next: CastrationService;

  constructor(references: CastrationLookup, next: CastrationService) {
    this.createRules = castrationDataValidator(references, { includePerson: true });
    this.updateRules = castrationDataValidator(references, { includePerson: false });
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    request: CastrationRequest,
    actorId: Id<"users">,
  ): Promise<Id<"castration_requests">> {
    await this.createRules.validate({ request });
    return await this.next.save(organizationId, request, actorId);
  }

  async update(id: Id<"castration_requests">, request: CastrationRequest): Promise<void> {
    await this.updateRules.validate({ request });
    await this.next.update(id, request);
  }
}
