import type { Doc, Id } from "../../_generated/dataModel";
import { forbidden, notFound } from "../../errors";
import type {
  AdoptionLookup,
  AdoptionService,
  CreateAdoptionInput,
  ReturnToOngInput,
  TransferTutorInput,
} from "../services/AdoptionService";
import { collectAdoptionPayloadErrors } from "./adoptionPayloadValidation";
import { ValidationNotification } from "./ValidationNotification";

/**
 * «validator» Elo da cadeia de validação de regras de contexto de adoção.
 *
 * Separa a barreira de existência/isolamento multi-tenant das validações de
 * negócio: todas as regras da operação são varridas em bloco usando
 * `ValidationNotification`, lançando uma única exceção ao final caso existam
 * falhas, antes de delegar a gravação ao repository.
 */
export class AdoptionValidator implements AdoptionService {
  private readonly lookup: AdoptionLookup;
  private readonly next: AdoptionService;
  private readonly organizationId?: Id<"organizations">;

  constructor(
    lookup: AdoptionLookup,
    next: AdoptionService,
    organizationId?: Id<"organizations">,
  ) {
    this.lookup = lookup;
    this.next = next;
    this.organizationId = organizationId;
  }

  private async requireScopedDog(
    dogId: Id<"dogs">,
    options: { checkOrg: boolean; maskForbiddenAsNotFound?: boolean },
  ): Promise<Doc<"dogs">> {
    const dog = await this.lookup.getDog(dogId);
    if (!dog) {
      throw notFound("Cão");
    }

    if (options.checkOrg) {
      const orgId = this.organizationId ?? dog.organization_id;
      if (dog.organization_id !== orgId) {
        throw options.maskForbiddenAsNotFound ? notFound("Cão") : forbidden();
      }
    }

    return dog;
  }

  private async requireScopedPerson(
    personId: Id<"people">,
    orgId: Id<"organizations">,
    options?: { maskForbiddenAsNotFound?: boolean },
  ): Promise<Doc<"people">> {
    const person = await this.lookup.getPerson(personId);
    if (!person) {
      throw notFound("Pessoa");
    }

    if (person.organization_id !== orgId) {
      throw options?.maskForbiddenAsNotFound ? notFound("Pessoa") : forbidden();
    }

    return person;
  }

  private async validateCreateRules(
    dog: Doc<"dogs">,
    input: CreateAdoptionInput,
    notification: ValidationNotification,
  ): Promise<void> {
    notification.addIf(
      dog.status_atual !== "na_ong",
      "Animal não está disponível para adoção.",
    );

    const responsavel = await this.lookup.getResponsavel(input.responsavel_ong_user_id);
    const isResponsavelValid =
      responsavel !== null && (await this.lookup.isResponsavelActiveMember(responsavel));
    notification.addIf(!isResponsavelValid, "Responsavel ONG inválido.");

    if (input.termo_adocao_storage_id) {
      try {
        await this.lookup.validatePdfStorage(input.termo_adocao_storage_id);
      } catch (error) {
        notification.addError(error);
      }
    }

    collectAdoptionPayloadErrors(input, notification);
  }

  async create(actor: Doc<"users">, input: CreateAdoptionInput): Promise<Id<"occurrences">> {
    const dog = await this.requireScopedDog(input.dogId, { checkOrg: true });
    const orgId = this.organizationId ?? dog.organization_id;
    await this.requireScopedPerson(input.personId, orgId);

    const notification = new ValidationNotification();
    await this.validateCreateRules(dog, input, notification);
    notification.throwIfHasErrors();

    return await this.next.create(actor, input);
  }

  async returnToOng(actor: Doc<"users">, input: ReturnToOngInput): Promise<Id<"occurrences">> {
    const dog = await this.requireScopedDog(input.dogId, { checkOrg: false });

    const notification = new ValidationNotification();
    notification.addIf(!dog.pessoa_atual_id, "Cão não possui tutor atual para devolução.");
    notification.addIf(!input.descricao.trim(), "Motivo da devolução obrigatório.");
    notification.throwIfHasErrors();

    return await this.next.returnToOng(actor, input);
  }

  async transferTutor(actor: Doc<"users">, input: TransferTutorInput): Promise<Id<"occurrences">> {
    const dog = await this.requireScopedDog(input.dogId, {
      checkOrg: true,
      maskForbiddenAsNotFound: true,
    });
    const orgId = this.organizationId ?? dog.organization_id;
    await this.requireScopedPerson(input.newPersonId, orgId, {
      maskForbiddenAsNotFound: true,
    });

    const notification = new ValidationNotification();
    notification.addIf(!dog.pessoa_atual_id, "Cão não possui tutor atual para transferencia.");
    notification.addIf(
      dog.pessoa_atual_id === input.newPersonId,
      "O tutor de destino deve ser diferente do tutor atual.",
    );
    notification.addIf(!input.descricao.trim(), "Descrição da transferencia obrigatória.");
    notification.throwIfHasErrors();

    return await this.next.transferTutor(actor, input);
  }
}
