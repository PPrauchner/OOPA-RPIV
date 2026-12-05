import type { Id } from "../../_generated/dataModel";
import type { Organization } from "../entities/Organization";
import type { Cnpj } from "../valueObjects/Cnpj";
import type { Slug } from "../valueObjects/Slug";

/**
 * «service» Contrato comum da cadeia de escrita da ONG.
 *
 * `OrganizationValidator` e `OrganizationRepository` implementam esta mesma
 * interface: a controladora só conhece o primeiro elo e chama `save`/`update`.
 * Cada elo faz a sua parte e entrega ao próximo (Cadeia de Responsabilidade,
 * PRD #147).
 */
export interface OrganizationService {
  save(organization: Organization, actorId?: Id<"users">): Promise<Id<"organizations">>;
  update(
    id: Id<"organizations">,
    organization: Organization,
    actorId?: Id<"users">,
  ): Promise<void>;
}

/** O que as regras da ONG precisam consultar. Implementado pelo repository. */
export interface OrganizationLookup {
  findIdBySlug(slug: Slug): Promise<Id<"organizations"> | null>;
  findIdByCnpj(cnpj: Cnpj): Promise<Id<"organizations"> | null>;
}
