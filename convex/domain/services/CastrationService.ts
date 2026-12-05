import type { Id } from "../../_generated/dataModel";
import type { CastrationRequest } from "../entities/CastrationRequest";

/**
 * «service» Contrato comum da cadeia de escrita da solicitação de castração.
 * `CastrationValidator` e `CastrationRepository` implementam esta interface.
 */
export interface CastrationService {
  save(
    organizationId: Id<"organizations">,
    request: CastrationRequest,
    actorId: Id<"users">,
  ): Promise<Id<"castration_requests">>;
  update(id: Id<"castration_requests">, request: CastrationRequest): Promise<void>;
}

/** O que as regras da castração consultam: se a pessoa e o animal existem na ONG. */
export interface CastrationLookup {
  personExists(id: Id<"people">): Promise<boolean>;
  dogExists(id: Id<"dogs">): Promise<boolean>;
}
