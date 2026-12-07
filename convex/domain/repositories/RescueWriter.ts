import type { Id } from "../../_generated/dataModel";
import type { RescueRequest } from "../entities/RescueRequest";

/** Contrato comum da cadeia de escrita da solicitação de resgate. */
export interface RescueWriter {
  save(
    organizationId: Id<"organizations">,
    rescue: RescueRequest,
    actorId: Id<"users">,
  ): Promise<Id<"rescue_requests">>;
  /** Grava a situação e a descrição da ONG de uma solicitação carregada. */
  update(rescue: RescueRequest): Promise<void>;
}
