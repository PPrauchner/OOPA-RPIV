import type { Id } from "../../_generated/dataModel";
import type { CastrationRequest } from "../entities/CastrationRequest";

/**
 * Contrato comum da cadeia de escrita da solicitação de castração.
 * `CastrationValidator` e `CastrationRepository` implementam esta interface.
 * `update` grava uma solicitação carregada, identificada pelo próprio `request.id`.
 */
export interface CastrationWriter {
  save(
    organizationId: Id<"organizations">,
    request: CastrationRequest,
    actorId: Id<"users">,
  ): Promise<Id<"castration_requests">>;
  update(request: CastrationRequest): Promise<void>;
}
