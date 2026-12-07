import type { Id } from "../../_generated/dataModel";
import type { RescueRequest } from "../entities/RescueRequest";
import type { BairroLookup } from "../repositories/BairroLookup";
import type { RescueLookup } from "../repositories/RescueLookup";
import type { RescueWriter } from "../repositories/RescueWriter";
import type { DataValidator } from "./DataValidator";
import { rescueDataValidator, type RescueRulesInput } from "./rescueDataValidator";

/**
 * «validator» Elo da cadeia de escrita do resgate.
 *
 * As referências são conferidas ao registrar. Mudar a situação ou a descrição
 * da ONG não mexe nelas, então passa direto.
 */
export class RescueValidator implements RescueWriter {
  private readonly rules: DataValidator<RescueRulesInput>;

  private readonly next: RescueWriter;

  constructor(references: RescueLookup, bairros: BairroLookup, next: RescueWriter) {
    this.rules = rescueDataValidator(references, bairros);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    rescue: RescueRequest,
    actorId: Id<"users">,
  ): Promise<Id<"rescue_requests">> {
    await this.rules.validate({ rescue });
    return await this.next.save(organizationId, rescue, actorId);
  }

  async update(rescue: RescueRequest): Promise<void> {
    await this.next.update(rescue);
  }
}
