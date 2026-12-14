import { describe, expect, it, vi } from "vitest";

import type { Doc, Id } from "../../_generated/dataModel";
import type {
  AdoptionLookup,
  AdoptionService,
  CreateAdoptionInput,
  ReturnToOngInput,
  TransferTutorInput,
} from "../services/AdoptionService";
import { AdoptionValidator } from "./AdoptionValidator";

const ORG_ID = "organizations_1" as Id<"organizations">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const PERSON_ID = "people_1" as Id<"people">;
const OTHER_PERSON_ID = "people_2" as Id<"people">;
const USER_ID = "users_1" as Id<"users">;
const OCCURRENCE_ID = "occurrences_1" as Id<"occurrences">;
const STORAGE_ID = "storage_1" as Id<"_storage">;

const actor = {
  _id: USER_ID,
  nome: "Admin",
  ativo: true,
  permissions: ["occurrences.create_adocao", "adoptions.create"],
} as unknown as Doc<"users">;

function fakeDog(override?: Partial<Doc<"dogs">>): Doc<"dogs"> {
  return {
    _id: DOG_ID,
    organization_id: ORG_ID,
    nome: "Rex",
    sexo: "macho",
    porte: "medio",
    castrado: true,
    vacinas_em_dia: true,
    status_atual: "na_ong",
    _creationTime: 1000,
    ...override,
  } as Doc<"dogs">;
}

function fakePerson(override?: Partial<Doc<"people">>): Doc<"people"> {
  return {
    _id: PERSON_ID,
    organization_id: ORG_ID,
    nome_completo: "Fulano",
    cpf: "12345678900",
    papeis: [],
    _creationTime: 1000,
    ...override,
  } as Doc<"people">;
}

function fakeResponsavel(override?: Partial<Doc<"users">>): Doc<"users"> {
  return {
    _id: USER_ID,
    nome: "Responsavel ONG",
    ativo: true,
    _creationTime: 1000,
    ...override,
  } as Doc<"users">;
}

function validCreateInput(): CreateAdoptionInput {
  return {
    dogId: DOG_ID,
    personId: PERSON_ID,
    data_adocao: Date.now(),
    numero_termo_adocao: "TERM-01",
    responsavel_ong_user_id: USER_ID,
    condicoes_adocao: "Bom lar",
    confirmou_documentos: true,
    confirmou_orientacoes: true,
  };
}

function createMocks(options?: {
  dog?: Doc<"dogs"> | null;
  person?: Doc<"people"> | null;
  responsavel?: Doc<"users"> | null;
  isResponsavelActive?: boolean;
  validatePdfError?: Error;
}) {
  const lookup: AdoptionLookup & {
    getDog: ReturnType<typeof vi.fn>;
    getPerson: ReturnType<typeof vi.fn>;
    getResponsavel: ReturnType<typeof vi.fn>;
    isResponsavelActiveMember: ReturnType<typeof vi.fn>;
    validatePdfStorage: ReturnType<typeof vi.fn>;
  } = {
    getDog: vi.fn(() => Promise.resolve(options?.dog !== undefined ? options.dog : fakeDog())),
    getPerson: vi.fn(() => Promise.resolve(options?.person !== undefined ? options.person : fakePerson())),
    getResponsavel: vi.fn(() => Promise.resolve(options?.responsavel !== undefined ? options.responsavel : fakeResponsavel())),
    isResponsavelActiveMember: vi.fn(() => Promise.resolve(options?.isResponsavelActive ?? true)),
    validatePdfStorage: vi.fn(() => {
      if (options?.validatePdfError) {
        return Promise.reject(options.validatePdfError);
      }
      return Promise.resolve();
    }),
  };

  const next: AdoptionService & {
    create: ReturnType<typeof vi.fn>;
    returnToOng: ReturnType<typeof vi.fn>;
    transferTutor: ReturnType<typeof vi.fn>;
  } = {
    create: vi.fn(() => Promise.resolve(OCCURRENCE_ID)),
    returnToOng: vi.fn(() => Promise.resolve(OCCURRENCE_ID)),
    transferTutor: vi.fn(() => Promise.resolve(OCCURRENCE_ID)),
  };

  return { lookup, next };
}

describe("AdoptionValidator", () => {
  describe("create", () => {
    it("recusa cão inexistente e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({ dog: null });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      await expect(validator.create(actor, validCreateInput())).rejects.toThrow(/cão/i);
      expect(next.create).not.toHaveBeenCalled();
    });

    it("recusa cão já adotado e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({ dog: fakeDog({ status_atual: "adotado" }) });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      await expect(validator.create(actor, validCreateInput())).rejects.toThrow(
        /Animal não está disponível para adoção/i,
      );
      expect(next.create).not.toHaveBeenCalled();
    });

    it("recusa pessoa inexistente e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({ person: null });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      await expect(validator.create(actor, validCreateInput())).rejects.toThrow(/pessoa/i);
      expect(next.create).not.toHaveBeenCalled();
    });

    it("recusa responsável inativo na ONG e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({ isResponsavelActive: false });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      await expect(validator.create(actor, validCreateInput())).rejects.toThrow(
        /Responsavel ONG inválido/i,
      );
      expect(next.create).not.toHaveBeenCalled();
    });

    it("recusa termo de adoção em PDF rejeitado pelo storage e não chama o próximo", async () => {
      const { lookup, next } = createMocks({
        validatePdfError: new Error("O arquivo deve ter no maximo 8 MB."),
      });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      await expect(
        validator.create(actor, {
          ...validCreateInput(),
          termo_adocao_storage_id: STORAGE_ID,
        }),
      ).rejects.toThrow(/8 MB/i);
      expect(next.create).not.toHaveBeenCalled();
    });

    it("recusa confirmação de documentos falsa e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks();
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      await expect(
        validator.create(actor, {
          ...validCreateInput(),
          confirmou_documentos: false,
        }),
      ).rejects.toThrow(/Confirme a entrega dos documentos/i);
      expect(next.create).not.toHaveBeenCalled();
    });

    it("varre todas as falhas simultâneas em create e lança uma única exceção", async () => {
      const { lookup, next } = createMocks({
        dog: fakeDog({ status_atual: "adotado" }),
        isResponsavelActive: false,
        validatePdfError: new Error("O arquivo deve ter no maximo 8 MB."),
      });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      let caught: unknown;
      try {
        await validator.create(actor, {
          ...validCreateInput(),
          termo_adocao_storage_id: STORAGE_ID,
          numero_termo_adocao: "   ",
          confirmou_documentos: false,
        });
      } catch (error) {
        caught = error;
      }

      const message = (caught as { data?: { message?: string } })?.data?.message ?? "";
      expect(message).toMatch(/Animal não está disponível para adoção/);
      expect(message).toMatch(/Responsavel ONG inválido/);
      expect(message).toMatch(/8 MB/);
      expect(message).toMatch(/Número do termo de adoção obrigatório/);
      expect(message).toMatch(/Confirme a entrega dos documentos/);
      expect(next.create).not.toHaveBeenCalled();
    });

    it("quando todas as regras passam, chama next.create exatamente uma vez", async () => {
      const { lookup, next } = createMocks();
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const result = await validator.create(actor, validCreateInput());
      expect(next.create).toHaveBeenCalledTimes(1);
      expect(result).toBe(OCCURRENCE_ID);
    });
  });

  describe("returnToOng", () => {
    it("recusa devolução de cão sem tutor atual e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({ dog: fakeDog({ pessoa_atual_id: undefined }) });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: ReturnToOngInput = {
        dogId: DOG_ID,
        descricao: "Motivo",
        photo_storage_ids: [],
      };

      await expect(validator.returnToOng(actor, input)).rejects.toThrow(/não possui tutor atual/i);
      expect(next.returnToOng).not.toHaveBeenCalled();
    });

    it("recusa motivo em branco e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({ dog: fakeDog({ pessoa_atual_id: PERSON_ID }) });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: ReturnToOngInput = {
        dogId: DOG_ID,
        descricao: "   ",
        photo_storage_ids: [],
      };

      await expect(validator.returnToOng(actor, input)).rejects.toThrow(/obrigatório/i);
      expect(next.returnToOng).not.toHaveBeenCalled();
    });

    it("varre todas as falhas simultâneas em returnToOng em uma única exceção", async () => {
      const { lookup, next } = createMocks({ dog: fakeDog({ pessoa_atual_id: undefined }) });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: ReturnToOngInput = {
        dogId: DOG_ID,
        descricao: "   ",
        photo_storage_ids: [],
      };

      let caught: unknown;
      try {
        await validator.returnToOng(actor, input);
      } catch (error) {
        caught = error;
      }

      const message = (caught as { data?: { message?: string } })?.data?.message ?? "";
      expect(message).toMatch(/não possui tutor atual/i);
      expect(message).toMatch(/Motivo da devolução obrigatório/i);
      expect(next.returnToOng).not.toHaveBeenCalled();
    });

    it("quando válido, chama next.returnToOng exatamente uma vez", async () => {
      const { lookup, next } = createMocks({ dog: fakeDog({ pessoa_atual_id: PERSON_ID }) });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: ReturnToOngInput = {
        dogId: DOG_ID,
        descricao: "Devolução por mudança",
        photo_storage_ids: [],
      };

      const result = await validator.returnToOng(actor, input);
      expect(next.returnToOng).toHaveBeenCalledTimes(1);
      expect(result).toBe(OCCURRENCE_ID);
    });
  });

  describe("transferTutor", () => {
    it("recusa transferência para o mesmo tutor e não chama o próximo elo", async () => {
      const { lookup, next } = createMocks({
        dog: fakeDog({ pessoa_atual_id: PERSON_ID }),
        person: fakePerson({ _id: PERSON_ID }),
      });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: TransferTutorInput = {
        dogId: DOG_ID,
        newPersonId: PERSON_ID,
        descricao: "Transferência familiar",
      };

      await expect(validator.transferTutor(actor, input)).rejects.toThrow(
        /deve ser diferente do tutor atual/i,
      );
      expect(next.transferTutor).not.toHaveBeenCalled();
    });

    it("varre todas as falhas simultâneas em transferTutor em uma única exceção", async () => {
      const { lookup, next } = createMocks({
        dog: fakeDog({ pessoa_atual_id: PERSON_ID }),
        person: fakePerson({ _id: PERSON_ID }),
      });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: TransferTutorInput = {
        dogId: DOG_ID,
        newPersonId: PERSON_ID,
        descricao: "   ",
      };

      let caught: unknown;
      try {
        await validator.transferTutor(actor, input);
      } catch (error) {
        caught = error;
      }

      const message = (caught as { data?: { message?: string } })?.data?.message ?? "";
      expect(message).toMatch(/deve ser diferente do tutor atual/i);
      expect(message).toMatch(/Descrição da transferencia obrigatória/i);
      expect(next.transferTutor).not.toHaveBeenCalled();
    });

    it("quando válido, chama next.transferTutor exatamente uma vez", async () => {
      const { lookup, next } = createMocks({
        dog: fakeDog({ pessoa_atual_id: PERSON_ID }),
        person: fakePerson({ _id: OTHER_PERSON_ID }),
      });
      const validator = new AdoptionValidator(lookup, next, ORG_ID);

      const input: TransferTutorInput = {
        dogId: DOG_ID,
        newPersonId: OTHER_PERSON_ID,
        descricao: "Transferência familiar",
      };

      const result = await validator.transferTutor(actor, input);
      expect(next.transferTutor).toHaveBeenCalledTimes(1);
      expect(result).toBe(OCCURRENCE_ID);
    });
  });
});
