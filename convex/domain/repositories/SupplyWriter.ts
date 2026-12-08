import type { Id } from "../../_generated/dataModel";
import type { Supply } from "../entities/Supply";

export interface SupplyWriter {
  save(item: Supply, actorId: Id<"users">): Promise<Id<"supplies">>;
  update(item: Supply, actorId: Id<"users">): Promise<void>;
  setActive(id: Id<"supplies">, active: boolean, actorId: Id<"users">): Promise<void>;
}
