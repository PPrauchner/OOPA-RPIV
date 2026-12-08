import type { Id } from "../../_generated/dataModel";
import type { ServiceItem } from "../entities/ServiceItem";

export interface ServiceItemWriter {
  save(item: ServiceItem, actorId: Id<"users">): Promise<Id<"services">>;
  update(item: ServiceItem, actorId: Id<"users">): Promise<void>;
  setActive(id: Id<"services">, active: boolean, actorId: Id<"users">): Promise<void>;
}
