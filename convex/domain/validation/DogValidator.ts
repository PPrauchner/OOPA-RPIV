import type { Id } from "../../_generated/dataModel";
import type { Dog } from "../entities/Dog";
import type { DogLookup, DogService } from "../services/DogService";
import type { DataValidator } from "./DataValidator";
import { dogDataValidator, type DogRulesInput } from "./dogDataValidator";

/**
 * «validator» Elo da cadeia de escrita do animal.
 *
 * Recebe a entidade já válida em formato, confere as regras que dependem do
 * banco (cadeia `dogDataValidator`) e, se passar, entrega ao próximo elo — em
 * produção, o `DogRepository`. Se uma regra falha, lança o `DomainError` e o
 * próximo elo nunca é chamado: nada é gravado.
 */
export class DogValidator implements DogService {
  private readonly rules: DataValidator<DogRulesInput>;
  private readonly next: DogService;

  constructor(dogs: DogLookup, next: DogService) {
    this.rules = dogDataValidator(dogs);
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    dog: Dog,
    actorId: Id<"users">,
  ): Promise<Id<"dogs">> {
    await this.rules.validate({ dog });
    return await this.next.save(organizationId, dog, actorId);
  }

  async update(id: Id<"dogs">, dog: Dog, actorId: Id<"users">): Promise<void> {
    await this.rules.validate({ dog, ownId: id });
    await this.next.update(id, dog, actorId);
  }

  /**
   * A situação não tem regra de contexto hoje: quais transições a ONG permite
   * ainda está em aberto (#133). Quando houver, entra como um elo novo.
   */
  async updateStatus(id: Id<"dogs">, dog: Dog, actorId: Id<"users">): Promise<void> {
    await this.next.updateStatus(id, dog, actorId);
  }
}
