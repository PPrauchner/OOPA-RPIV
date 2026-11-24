import { describe, expect, it, vi } from "vitest";

import type { Doc, Id } from "../../../_generated/dataModel";
import { Person } from "../../../domain/entities/Person";
import type { BairroLookup } from "../../../domain/services/BairroLookup";
import type {
  PersonLookup,
  PersonService,
} from "../../../domain/services/PersonService";
import { PersonValidator } from "../../../domain/validation/PersonValidator";

const ORGANIZATION_ID = "organizations_1" as Id<"organizations">;
const ACTOR_ID = "users_1" as Id<"users">;
const PERSON_ID = "people_1" as Id<"people">;
const OTHER_PERSON_ID = "people_2" as Id<"people">;

function person() {
  return Person.create({
    nome_completo: "Maria",
    cpf: "52998224725",
    rg: "1234567",
  });
}

function lookups(foundCpf: Id<"people"> | null = null): {
  people: PersonLookup;
  bairros: BairroLookup;
} {
  return {
    people: {
      findIdByCpf: vi.fn(() => Promise.resolve(foundCpf)),
      findIdByRg: vi.fn(() => Promise.resolve(null)),
    },
    bairros: {
      findById: vi.fn(() => Promise.resolve(null as Doc<"bairros"> | null)),
      isActive: vi.fn(() => Promise.resolve(false)),
    },
  };
}

function nextLink(): PersonService & {
  save: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
} {
  return {
    save: vi.fn(() => Promise.resolve(PERSON_ID)),
    update: vi.fn(() => Promise.resolve()),
  };
}

describe("PersonValidator", () => {
  it("regra falhando interrompe a cadeia e não chama a etapa final", async () => {
    const next = nextLink();
    const repositories = lookups(OTHER_PERSON_ID);

    await expect(
      new PersonValidator(repositories, next).save(ORGANIZATION_ID, person(), ACTOR_ID),
    ).rejects.toThrow("Já existe uma pessoa com este CPF.");

    expect(repositories.people.findIdByRg).not.toHaveBeenCalled();
    expect(next.save).not.toHaveBeenCalled();
  });

  it("todas as regras passando chamam a etapa final exatamente uma vez", async () => {
    const next = nextLink();

    const result = await new PersonValidator(lookups(), next).save(
      ORGANIZATION_ID,
      person(),
      ACTOR_ID,
    );

    expect(next.save).toHaveBeenCalledTimes(1);
    expect(result).toBe(PERSON_ID);
  });
});
