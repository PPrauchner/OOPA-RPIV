import type { Doc, Id } from "../../_generated/dataModel";
import type { ServiceItem } from "../entities/ServiceItem";

export interface ServiceItemLookup {
  findById(id: Id<"services">): Promise<ServiceItem | null>;
  findDocumentById(id: Id<"services">): Promise<Doc<"services"> | null>;
  findByName(name: string, excluding?: Id<"services">): Promise<ServiceItem | null>;
  list(search?: string, active?: boolean): Promise<Doc<"services">[]>;
}
