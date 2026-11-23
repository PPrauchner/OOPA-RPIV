import type { Id } from "../../_generated/dataModel";
import type { Dog } from "../entities/Dog";
import type { DogLookup } from "../repositories/DogLookup";
import type { DogWriter } from "../repositories/DogWriter";
import type { DataValidator } from "./DataValidator";
import { dogDataValidator, type DogRulesInput } from "./dogDataValidator";

/**
 * «validator» Elo da cadeia de escrita do animal.
 *
 * Recebe o animal já válido em formato, confere as regras que dependem do
 * banco (cadeia `dogDataValidator`) e, se passar, entrega ao próximo elo — em
 * produção, o `DogRepository`. Se uma regra falha, lança o `DomainError` e o
 * próximo elo nunca é chamado: nada é gravado.
 *
 * Só confere o que a operação muda: o microchip nasce no cadastro e nenhuma
 * operação o altera depois, então só o `save` roda a regra de unicidade.
 */
export class DogValidator implements DogWriter {
  private readonly rules: DataValidator<DogRulesInput>;
  private readonly next: DogWriter;

  constructor(dogs: DogLookup, next: DogWriter) {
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

  /** Editar a ficha não muda o microchip: dado antigo não passa a impedir a edição. */
  async update(dog: Dog, actorId: Id<"users">): Promise<void> {
    await this.next.update(dog, actorId);
  }

  /**
   * A situação não tem regra de contexto hoje: quais transições a ONG permite
   * ainda está em aberto (#133). Quando houver, entra como um elo novo.
   */
  async updateStatus(dog: Dog, actorId: Id<"users">): Promise<void> {
    await this.next.updateStatus(dog, actorId);
  }
}
