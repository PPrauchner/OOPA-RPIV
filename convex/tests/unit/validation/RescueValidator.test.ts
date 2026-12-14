import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../../_generated/dataModel";
import { RescueRequest } from "../../../domain/entities/RescueRequest";
import { RescueValidator } from "../../../domain/validation/RescueValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const RESCUE_ID = "rescue_requests_1" as Id<"rescue_requests">;

const rescue = RescueRequest.create({
  tipo: "preso",
  gravidade: "media",
  descricao_solicitante: "No bueiro",
  bairro_id: "bairros_1" as Id<"bairros">,
  dog_id: "dogs_1" as Id<"dogs">,
  solicitante_id: "people_1" as Id<"people">,
  fotos: [],
});

function setup(found: { bairro?: boolean; dog?: boolean; person?: boolean } = {}) {
  const next = {
    save: vi.fn(() => Promise.resolve(RESCUE_ID)),
    update: vi.fn(() => Promise.resolve()),
  };
  const validator = new RescueValidator(
    {
      dogExists: vi.fn(() => Promise.resolve(found.dog ?? true)),
      personExists: vi.fn(() => Promise.resolve(found.person ?? true)),
    },
    {
      findById: vi.fn(() => Promise.resolve(null)),
      isActive: vi.fn(() => Promise.resolve(found.bairro ?? true)),
    },
    next,
  );
  return { validator, next };
}

describe("RescueValidator", () => {
  it.each([
    ["bairro inativo", { bairro: false }, /bairro inválido/i],
    ["animal inexistente", { dog: false }, /cão/i],
    ["solicitante inexistente", { person: false }, /pessoa/i],
  ])("%s não chama a etapa final", async (_, found, message) => {
    const { validator, next } = setup(found);

    await expect(validator.save(ORGANIZATION_ID, rescue, ACTOR_ID)).rejects.toThrow(message);

    expect(next.save).not.toHaveBeenCalled();
  });

  it("todas as regras passando chamam a etapa final exatamente uma vez", async () => {
    const { validator, next } = setup();

    await validator.save(ORGANIZATION_ID, rescue, ACTOR_ID);

    expect(next.save).toHaveBeenCalledTimes(1);
  });

  it("mudar a situação não confere as referências de novo", async () => {
    const { validator, next } = setup({ bairro: false, dog: false, person: false });

    await validator.update(rescue);

    expect(next.update).toHaveBeenCalledTimes(1);
  });
});
