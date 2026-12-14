import type { Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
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
 * Quando o guardião muda, confere se o novo guardião existe na ONG ativa (R3).
 */
export class DogValidator implements DogWriter {
  private readonly rules: DataValidator<DogRulesInput>;
  private readonly lookups: DogLookup;
  private readonly next: DogWriter;

  constructor(dogs: DogLookup, next: DogWriter) {
    this.rules = dogDataValidator(dogs);
    this.lookups = dogs;
    this.next = next;
  }

  async save(
    organizationId: Id<"organizations">,
    dog: Dog,
    actorId: Id<"users">,
  ): Promise<Id<"dogs">> {
    await this.rules.validate({ dog });
    if (dog.pessoaAtualId) {
      const exists = await this.lookups.personExists(dog.pessoaAtualId);
      if (!exists) {
        throw validationError("Pessoa não encontrada.");
      }
    }
    return await this.next.save(organizationId, dog, actorId);
  }

  /** Editar a ficha não muda o microchip: dado antigo não passa a impedir a edição. */
  async update(dog: Dog, actorId?: Id<"users">): Promise<void> {
    if (dog.pessoaAtualId) {
      const exists = await this.lookups.personExists(dog.pessoaAtualId);
      if (!exists) {
        throw validationError("Pessoa não encontrada.");
      }
    }
    await this.next.update(dog, actorId);
  }

  /**
   * Atualização de status e guarda pelo Domain Service ou controlador.
   */
  async updateStatus(dog: Dog, actorId?: Id<"users">): Promise<void> {
    if (dog.pessoaAtualId) {
      const exists = await this.lookups.personExists(dog.pessoaAtualId);
      if (!exists) {
        throw validationError("Pessoa não encontrada.");
      }
    }
    await this.next.updateStatus(dog, actorId);
  }
}
