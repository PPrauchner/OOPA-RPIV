import { describe, expect, expectTypeOf, it } from "vitest";

import type { Doc, Id } from "../../_generated/dataModel";
import {
  CastrationRequest,
  type CastrationDocument,
  type CastrationInput,
} from "./CastrationRequest";

const PEOPLE_ID = "people_1" as Id<"people">;
const DOG_ID = "dogs_1" as Id<"dogs">;
const REQUESTED_AT = 1_700_000_000_000;
const SCHEDULED_AT = 1_700_500_000_000;

const input: CastrationInput = {
  pessoa_id: PEOPLE_ID,
  animal_descricao: {
    nome: "  Mel  ",
    especie: "gato",
    porte: "pequeno",
    sexo: "femea",
    cor: " preta ",
  },
  observacoes: "  Urgente ",
};

function aguardando(): CastrationRequest {
  return CastrationRequest.create(input, REQUESTED_AT);
}

function agendada(): CastrationRequest {
  const request = aguardando();
  request.changeStatus("agendada", SCHEDULED_AT);
  return request;
}

describe("CastrationRequest.create", () => {
  it("nasce aguardando, na fila a partir do momento do pedido, com os textos tratados", () => {
    const request = aguardando();

    expect(request.status).toBe("aguardando");
    expect(request.dataSolicitacao).toBe(REQUESTED_AT);
    expect(request.dataAgendada).toBeUndefined();
    expect(request.animalDescricao.nome).toBe("Mel");
    expect(request.animalDescricao.cor).toBe("preta");
    expect(request.observacoes).toBe("Urgente");
  });
});

describe("CastrationRequest.changeStatus", () => {
  it("recusa ir direto para realizada", () => {
    expect(() => aguardando().changeStatus("realizada")).toThrow(/concluir/i);
    expect(() => agendada().changeStatus("realizada", SCHEDULED_AT)).toThrow(/concluir/i);
  });

  it("recusa agendar sem data agendada", () => {
    expect(() => aguardando().changeStatus("agendada")).toThrow(
      "Informe a data agendada para agendar a castração.",
    );
  });

  it("agenda quando a data vem", () => {
    const request = aguardando();

    request.changeStatus("agendada", SCHEDULED_AT);

    expect(request.status).toBe("agendada");
    expect(request.dataAgendada).toBe(SCHEDULED_AT);
  });

  it("reagendar sem informar a data mantém a que já estava", () => {
    const request = agendada();

    request.changeStatus("agendada");

    expect(request.status).toBe("agendada");
    expect(request.dataAgendada).toBe(SCHEDULED_AT);
  });

  it("cancelar, marcar falta e voltar a aguardando continuam permitidos", () => {
    const request = agendada();

    request.changeStatus("cancelada");
    expect(request.status).toBe("cancelada");
    request.changeStatus("nao_compareceu");
    expect(request.status).toBe("nao_compareceu");
    request.changeStatus("aguardando");
    expect(request.status).toBe("aguardando");
    expect(request.dataAgendada).toBe(SCHEDULED_AT);
  });

  it("um pedido recusado não altera a solicitação", () => {
    const request = aguardando();

    expect(() => request.changeStatus("agendada")).toThrow();

    expect(request.status).toBe("aguardando");
    expect(request.dataAgendada).toBeUndefined();
  });
});

describe("CastrationRequest.markDone", () => {
  it("conclui e vincula o animal", () => {
    const request = agendada();

    request.markDone(DOG_ID);

    expect(request.status).toBe("realizada");
    expect(request.dogId).toBe(DOG_ID);
  });

  it("recusa concluir o que já foi concluído", () => {
    const request = agendada();
    request.markDone(DOG_ID);

    expect(() => request.markDone(DOG_ID)).toThrow("Solicitação já marcada como realizada.");
    expect(() => request.assertCanMarkDone()).toThrow("Solicitação já marcada como realizada.");
  });
});

describe("CastrationRequest.reorder", () => {
  it("muda a posição na fila sem mexer na situação", () => {
    const request = aguardando();

    request.reorder(REQUESTED_AT - 1000);

    expect(request.dataSolicitacao).toBe(REQUESTED_AT - 1000);
    expect(request.status).toBe("aguardando");
  });
});

describe("CastrationRequest.toNewDog", () => {
  it("cadastra o animal castrado, sem microchip nem foto, na pessoa que pediu", () => {
    const dog = aguardando().toNewDog();

    expect(dog.nome).toBe("Mel");
    expect(dog.especie).toBe("gato");
    expect(dog.corPelagem).toBe("preta");
    expect(dog.castrado).toBe(true);
    expect(dog.vacinasEmDia).toBe(false);
    expect(dog.statusAtual).toBe("na_ong");
    expect(dog.pessoaAtualId).toBe(PEOPLE_ID);
    expect(dog.microchip).toBeUndefined();
    expect(dog.fotoPerfilStorageId).toBeUndefined();
    expect(dog.observacoes).toBe("Urgente");
  });

  it("sem nome informado, o animal fica como 'Sem nome'", () => {
    const request = CastrationRequest.create(
      { ...input, animal_descricao: { ...input.animal_descricao, nome: "  " } },
      REQUESTED_AT,
    );

    expect(request.toNewDog().nome).toBe("Sem nome");
  });
});

describe("identidade da solicitação", () => {
  it("a solicitação nova ainda não tem id, e a que vem do banco carrega o dela", () => {
    const castrationId = "castration_requests_1" as Id<"castration_requests">;

    expect(aguardando().id).toBeUndefined();
    expect(
      CastrationRequest.fromDocument({ ...aguardando().toDocument(), _id: castrationId }).id,
    ).toBe(castrationId);
  });
});

describe("persistência", () => {
  it("fromDocument → toDocument não perde nada", () => {
    const document: CastrationDocument = {
      pessoa_id: PEOPLE_ID,
      dog_id: DOG_ID,
      animal_descricao: { nome: " como está ", especie: "cao", porte: "grande", sexo: "macho" },
      data_solicitacao: REQUESTED_AT,
      data_agendada: SCHEDULED_AT,
      status: "agendada",
      observacoes: " como está ",
    };

    expect(CastrationRequest.fromDocument(document).toDocument()).toEqual(document);
  });

  it("documento cobre todos os campos da tabela castration_requests", () => {
    type Sistema = "_id" | "_creationTime";
    type Controle = "organization_id" | "criado_em" | "criado_por";

    expectTypeOf<keyof Doc<"castration_requests">>().toEqualTypeOf<
      keyof CastrationDocument | Sistema | Controle
    >();
  });
});
