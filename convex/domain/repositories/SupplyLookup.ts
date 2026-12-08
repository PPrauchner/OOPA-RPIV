import type { Doc, Id } from "../../_generated/dataModel";
import type { Supply } from "../entities/Supply";

export interface SupplyLookup {
  findById(id: Id<"supplies">): Promise<Supply | null>;
  findDocumentById(id: Id<"supplies">): Promise<Doc<"supplies"> | null>;
  findByName(name: string, excluding?: Id<"supplies">): Promise<Supply | null>;
  list(search?: string, active?: boolean): Promise<Doc<"supplies">[]>;
}
