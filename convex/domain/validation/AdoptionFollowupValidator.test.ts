import { describe, expect, it, vi } from "vitest";

import type { Doc, Id } from "../../_generated/dataModel";
import { AdoptionFollowup } from "../entities/AdoptionFollowup";
import type {
  AdoptionFollowupLookup,
  AdoptionFollowupRecord,
  AdoptionFollowupService,
  RegisterContactInput,
} from "../services/AdoptionFollowupService";
import { AdoptionFollowupValidator } from "./AdoptionFollowupValidator";

const FOLLOWUP_ID = "followup_1" as Id<"adoption_followups">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const PERSON_ID = "people_1" as Id<"people">;
const OCCURRENCE_ID = "occurrences_1" as Id<"occurrences">;
const ACTOR_ID = "users_1" as Id<"users">;

const actor = {
  _id: ACTOR_ID,
  nome: "Admin",
  ativo: true,
  permissions: ["adoptions.manage"],
} as unknown as Doc<"users">;

function fakeFollowup(status: "pendente" | "contatado" | "sem_resposta" = "pendente"): AdoptionFollowupRecord {
  const entity = AdoptionFollowup.createInitial({
    dog_id: DOG_ID,
    pessoa_id: PERSON_ID,
    occurrence_id_adocao: OCCURRENCE_ID,
    data_adocao: Date.now(),
  });
  if (status !== "pendente") {
    entity.registerContact({ status, resultado: "Encerrado", now: Date.now() });
  }

  const document = {
    _id: FOLLOWUP_ID,
    _creationTime: 1000,
    organization_id: "organizations_1" as Id<"organizations">,
    ...entity.toDocument(),
  } as Doc<"adoption_followups">;

  return { id: FOLLOWUP_ID, document, followup: entity };
}

function createMocks(options?: { record?: AdoptionFollowupRecord | null }) {
  const lookup: AdoptionFollowupLookup & {
    findById: ReturnType<typeof vi.fn>;
  } = {
    findById: vi.fn(() =>
      Promise.resolve(options?.record !== undefined ? options.record : fakeFollowup()),
    ),
  };

  const next: AdoptionFollowupService & {
    registerContact: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  } = {
    registerContact: vi.fn(() => Promise.resolve(null)),
    save: vi.fn(() => Promise.resolve(FOLLOWUP_ID)),
    update: vi.fn(() => Promise.resolve()),
  };

  return { lookup, next };
}

describe("AdoptionFollowupValidator", () => {
  it("recusa acompanhamento inexistente e não chama o próximo elo", async () => {
    const { lookup, next } = createMocks({ record: null });
    const validator = new AdoptionFollowupValidator(lookup, next);

    const input: RegisterContactInput = {
      followupId: FOLLOWUP_ID,
      status: "contatado",
      resultado: "Tudo bem",
    };

    await expect(validator.registerContact(actor, input)).rejects.toThrow(
      /Acompanhamento pós-adoção/i,
    );
    expect(next.registerContact).not.toHaveBeenCalled();
  });

  it("recusa acompanhamento já encerrado e não chama o próximo elo", async () => {
    const { lookup, next } = createMocks({ record: fakeFollowup("contatado") });
    const validator = new AdoptionFollowupValidator(lookup, next);

    const input: RegisterContactInput = {
      followupId: FOLLOWUP_ID,
      status: "contatado",
      resultado: "Tudo bem",
    };

    await expect(validator.registerContact(actor, input)).rejects.toThrow(
      /já foi encerrado/i,
    );
    expect(next.registerContact).not.toHaveBeenCalled();
  });

  it("recusa observação do contato em branco e não chama o próximo elo", async () => {
    const { lookup, next } = createMocks();
    const validator = new AdoptionFollowupValidator(lookup, next);

    const input: RegisterContactInput = {
      followupId: FOLLOWUP_ID,
      status: "contatado",
      resultado: "   ",
    };

    await expect(validator.registerContact(actor, input)).rejects.toThrow(
      /Informe a observação do contato/i,
    );
    expect(next.registerContact).not.toHaveBeenCalled();
  });

  it("varre todas as falhas simultâneas e lança uma única exceção", async () => {
    const { lookup, next } = createMocks({ record: fakeFollowup("contatado") });
    const validator = new AdoptionFollowupValidator(lookup, next);

    const input: RegisterContactInput = {
      followupId: FOLLOWUP_ID,
      status: "contatado",
      resultado: "   ",
    };

    let caught: unknown;
    try {
      await validator.registerContact(actor, input);
    } catch (error) {
      caught = error;
    }

    const message = (caught as { data?: { message?: string } })?.data?.message ?? "";
    expect(message).toMatch(/já foi encerrado/i);
    expect(message).toMatch(/Informe a observação do contato/i);
    expect(next.registerContact).not.toHaveBeenCalled();
  });

  it("quando válido, chama next.registerContact exatamente uma vez", async () => {
    const { lookup, next } = createMocks();
    const validator = new AdoptionFollowupValidator(lookup, next);

    const input: RegisterContactInput = {
      followupId: FOLLOWUP_ID,
      status: "contatado",
      resultado: "Tudo em ordem com o animal",
    };

    const result = await validator.registerContact(actor, input);
    expect(next.registerContact).toHaveBeenCalledTimes(1);
    expect(result).toBeNull();
  });
});
