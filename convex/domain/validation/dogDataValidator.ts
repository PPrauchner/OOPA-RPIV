import type { Id } from "../../_generated/dataModel";
import type { DatabaseReader } from "../../_generated/server";
import { conflict, validationError } from "../../errors";
import { Microchip } from "../valueObjects/Microchip";
import { DataValidator } from "./DataValidator";

export type DogValidationPayload = {
  nome: string;
  microchip?: string;
  foto_perfil_storage_id?: Id<"_storage">;
};

export type DatabaseContext = {
  db: DatabaseReader;
};

/**
 * 1º Elo: Verificação de campos obrigatórios do animal.
 */
export class DogRequiredFieldsDataValidator extends DataValidator<DogValidationPayload> {
  private readonly isCreate: boolean;

  constructor(options?: { isCreate?: boolean }) {
    super();
    this.isCreate = options?.isCreate ?? false;
  }

  protected handle(data: DogValidationPayload): void {
    if (!data.nome || !data.nome.trim()) {
      throw validationError("Nome obrigatório.");
    }

    if (this.isCreate && !data.foto_perfil_storage_id) {
      throw validationError("Foto de perfil obrigatória.");
    }
  }
}

/**
 * 2º Elo: Verificação de formato do Microchip (se fornecido).
 */
export class DogMicrochipFormatDataValidator extends DataValidator<DogValidationPayload> {
  protected handle(data: DogValidationPayload): void {
    if (data.microchip && data.microchip.trim().length > 0) {
      Microchip.create(data.microchip);
    }
  }
}

/**
 * 3º Elo: Unicidade do Microchip dentro da ONG (isolamento multi-tenant).
 */
export class DogUniqueMicrochipDataValidator extends DataValidator<DogValidationPayload> {
  private readonly ctx: DatabaseContext;
  private readonly organizationId: Id<"organizations">;
  private readonly excludeDogId?: Id<"dogs">;

  constructor(
    ctx: DatabaseContext,
    organizationId: Id<"organizations">,
    excludeDogId?: Id<"dogs">,
  ) {
    super();
    this.ctx = ctx;
    this.organizationId = organizationId;
    this.excludeDogId = excludeDogId;
  }

  protected async handle(data: DogValidationPayload): Promise<void> {
    if (!data.microchip || !data.microchip.trim()) {
      return;
    }

    const normalized = Microchip.normalize(data.microchip);
    const existing = await this.ctx.db
      .query("dogs")
      .withIndex("by_organization_and_microchip", (q) =>
        q.eq("organization_id", this.organizationId).eq("microchip", normalized),
      )
      .unique();

    if (existing && existing._id !== this.excludeDogId) {
      throw conflict("Já existe um animal com este microchip.");
    }
  }
}

/**
 * Fábrica da cadeia de validação de criação e edição de animal.
 */
export function dogDataValidator(
  ctx: DatabaseContext,
  organizationId: Id<"organizations">,
  options?: { excludeDogId?: Id<"dogs">; isCreate?: boolean },
): DataValidator<DogValidationPayload> {
  const required = new DogRequiredFieldsDataValidator({ isCreate: options?.isCreate });
  const format = new DogMicrochipFormatDataValidator();
  const uniqueMicrochip = new DogUniqueMicrochipDataValidator(
    ctx,
    organizationId,
    options?.excludeDogId,
  );

  required.setNext(format).setNext(uniqueMicrochip);
  return required;
}
