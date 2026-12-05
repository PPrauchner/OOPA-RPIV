import type { Id } from "../../_generated/dataModel";
import type { Cnpj } from "../valueObjects/Cnpj";
import type { Slug } from "../valueObjects/Slug";

/** O que as regras da ONG precisam consultar. Implementado pelo repository. */
export interface OrganizationLookup {
  findIdBySlug(slug: Slug): Promise<Id<"organizations"> | null>;
  findIdByCnpj(cnpj: Cnpj): Promise<Id<"organizations"> | null>;
}
