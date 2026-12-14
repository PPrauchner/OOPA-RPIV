import type { Id } from "../../_generated/dataModel";

/** Consulta usada pela regra do limite de fotos, sempre limitada à ONG ativa. Implementada pelo repository. */
export interface DogPhotoLookup {
  countByDog(dogId: Id<"dogs">): Promise<number>;
}
