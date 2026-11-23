import type { Doc, Id } from "../../_generated/dataModel";
import { forbidden, notFound, validationError } from "../../errors";
import type {
  AdoptionLookup,
  AdoptionService,
  CreateAdoptionInput,
  ReturnToOngInput,
  TransferTutorInput,
} from "../services/AdoptionService";

/**
 * «validator» Elo da cadeia de validação de regras de contexto de adoção.
 *
 * Confere disponibilidade do animal, existência e escopo das pessoas, vínculo
 * ativo do responsável da ONG e validação de documentos anexados antes de
 * delegar a gravação ao repository.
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

  async create(actor: Doc<"users">, input: CreateAdoptionInput): Promise<Id<"occurrences">> {
    const dog = await this.lookup.getDog(input.dogId);
    if (!dog) {
      throw notFound("Cão");
    }

    const orgId = this.organizationId ?? dog.organization_id;
    if (dog.organization_id !== orgId) {
      throw forbidden();
    }

    if (dog.status_atual !== "na_ong") {
      throw validationError("Animal não está disponível para adoção.");
    }

    const person = await this.lookup.getPerson(input.personId);
    if (!person) {
      throw notFound("Pessoa");
    }

    if (person.organization_id !== orgId) {
      throw forbidden();
    }

    const responsavel = await this.lookup.getResponsavel(input.responsavel_ong_user_id);
    if (
      !responsavel ||
      !(await this.lookup.isResponsavelActiveMember(responsavel))
    ) {
      throw validationError("Responsavel ONG inválido.");
    }

    if (input.termo_adocao_storage_id) {
      await this.lookup.validatePdfStorage(input.termo_adocao_storage_id);
    }

    if (!Number.isFinite(input.data_adocao) || input.data_adocao <= 0) {
      throw validationError("Data de adoção inválida.");
    }
    if (!input.numero_termo_adocao.trim()) {
      throw validationError("Número do termo de adoção obrigatório.");
    }
    if (!input.condicoes_adocao.trim()) {
      throw validationError("Condições de adoção obrigatórias.");
    }
    if (!input.confirmou_documentos) {
      throw validationError("Confirme a entrega dos documentos.");
    }
    if (!input.confirmou_orientacoes) {
      throw validationError("Confirme as orientacoes ao tutor.");
    }

    return await this.next.create(actor, input);
  }

  async returnToOng(actor: Doc<"users">, input: ReturnToOngInput): Promise<Id<"occurrences">> {
    const dog = await this.lookup.getDog(input.dogId);
    if (!dog) {
      throw notFound("Cão");
    }

    if (!dog.pessoa_atual_id) {
      throw validationError("Cão não possui tutor atual para devolução.");
    }

    const descricao = input.descricao.trim();
    if (!descricao) {
      throw validationError("Motivo da devolução obrigatório.");
    }

    return await this.next.returnToOng(actor, input);
  }

  async transferTutor(actor: Doc<"users">, input: TransferTutorInput): Promise<Id<"occurrences">> {
    const dog = await this.lookup.getDog(input.dogId);
    const orgId = this.organizationId ?? dog?.organization_id;
    if (!dog || dog.organization_id !== orgId) {
      throw notFound("Cão");
    }

    if (!dog.pessoa_atual_id) {
      throw validationError("Cão não possui tutor atual para transferencia.");
    }

    const newPerson = await this.lookup.getPerson(input.newPersonId);
    if (!newPerson || newPerson.organization_id !== orgId) {
      throw notFound("Pessoa");
    }

    if (dog.pessoa_atual_id === input.newPersonId) {
      throw validationError("O tutor de destino deve ser diferente do tutor atual.");
    }

    const descricao = input.descricao.trim();
    if (!descricao) {
      throw validationError("Descrição da transferencia obrigatória.");
    }

    return await this.next.transferTutor(actor, input);
  }
}
