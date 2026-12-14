import { describe, expect, it } from "vitest";

import type { Id } from "../../_generated/dataModel";
import { AdoptionFollowup, DAY_IN_MS } from "./AdoptionFollowup";

describe("AdoptionFollowup", () => {
  const dogId = "dog_1" as Id<"dogs">;
  const pessoaId = "person_1" as Id<"people">;
  const occurrenceIdAdocao = "occ_adocao" as Id<"occurrences">;
  const visitOccurrenceId = "occ_visit" as Id<"occurrences">;

  it("calcula a primeira data prevista 3 meses após a adoção com clamping", () => {
    // 31 de Janeiro de 2026 -> 3 meses depois -> 30 de Abril de 2026
    const adocaoJan31 = Date.UTC(2026, 0, 31);
    const primeiraData = AdoptionFollowup.firstDueDate(adocaoJan31);
    expect(primeiraData).toBe(Date.UTC(2026, 3, 30));

    // 15 de Março de 2026 -> 15 de Junho de 2026
    const adocaoMar15 = Date.UTC(2026, 2, 15);
    expect(AdoptionFollowup.firstDueDate(adocaoMar15)).toBe(Date.UTC(2026, 5, 15));
  });

  it("calcula a próxima data prevista 6 meses após o contato", () => {
    // 10 de Janeiro -> 10 de Julho
    const contato = Date.UTC(2026, 0, 10);
    const proximaData = AdoptionFollowup.nextDueDate(contato);
    expect(proximaData).toBe(Date.UTC(2026, 6, 10));

    // 31 de Agosto -> 28 de Fevereiro (ano não bissexto 2027)
    const contatoAgo31 = Date.UTC(2026, 7, 31);
    expect(AdoptionFollowup.nextDueDate(contatoAgo31)).toBe(Date.UTC(2027, 1, 28));
  });

  it("cria o acompanhamento inicial na sequência 1 e pendente", () => {
    const dataAdocao = Date.UTC(2026, 0, 15);
    const followup = AdoptionFollowup.createInitial({
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_adocao: dataAdocao,
    });

    expect(followup.sequencia).toBe(1);
    expect(followup.status).toBe("pendente");
    expect(followup.tentativas).toBe(0);
    expect(followup.dataPrevista).toBe(Date.UTC(2026, 3, 15));
  });

  it("identifica corretamente se está vencido (isOverdue)", () => {
    const dataAdocao = Date.UTC(2026, 0, 15);
    const followup = AdoptionFollowup.createInitial({
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_adocao: dataAdocao,
    });
    const dataPrevista = followup.dataPrevista;

    expect(followup.isOverdue(dataPrevista - 1)).toBe(false);
    expect(followup.isOverdue(dataPrevista)).toBe(true);
    expect(followup.isOverdue(dataPrevista + DAY_IN_MS)).toBe(true);

    // Se já foi contatado, não é overdue
    followup.registerContact({
      status: "contatado",
      resultado: "Tudo bem",
      now: dataPrevista,
    });
    expect(followup.isOverdue(dataPrevista + DAY_IN_MS)).toBe(false);
  });

  it("calcula dias de atraso e escalação após 7 dias", () => {
    const dataAdocao = Date.UTC(2026, 0, 10);
    const followup = AdoptionFollowup.createInitial({
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_adocao: dataAdocao,
    });
    const due = followup.dataPrevista;

    expect(followup.dueDelayInDays(due - 1000)).toBe(0);
    expect(followup.dueDelayInDays(due + 3 * DAY_IN_MS)).toBe(3);
    expect(followup.isEscalated(due + 6 * DAY_IN_MS)).toBe(false);
    expect(followup.isEscalated(due + 7 * DAY_IN_MS)).toBe(true);
  });

  it("registra contato com sucesso e gera próximo acompanhamento", () => {
    const now = Date.UTC(2026, 3, 15);
    const followup = AdoptionFollowup.createInitial({
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_adocao: Date.UTC(2026, 0, 15),
    });

    followup.registerContact({
      status: "contatado",
      resultado: "Tudo ótimo com a adoção",
      now,
    });

    expect(followup.status).toBe("contatado");
    expect(followup.tentativas).toBe(1);
    expect(followup.ultimaTentativaEm).toBe(now);
    expect(followup.resultado).toBe("Tudo ótimo com a adoção");

    const next = followup.buildNextFollowup(now);
    expect(next.sequencia).toBe(2);
    expect(next.status).toBe("pendente");
    expect(next.tentativas).toBe(0);
    expect(next.dataPrevista).toBe(AdoptionFollowup.nextDueDate(now));
  });

  it("registra sem_resposta vinculando visita", () => {
    const now = Date.UTC(2026, 3, 15);
    const followup = AdoptionFollowup.createInitial({
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_adocao: Date.UTC(2026, 0, 15),
    });

    followup.registerContact({
      status: "sem_resposta",
      resultado: "Telefone não atende",
      now,
      ocorrenciaVisitaId: visitOccurrenceId,
    });

    expect(followup.status).toBe("sem_resposta");
    expect(followup.tentativas).toBe(1);
    expect(followup.ocorrenciaVisitaId).toBe(visitOccurrenceId);
  });

  it("recusa registrar contato se já encerrado ou observação vazia", () => {
    const now = Date.UTC(2026, 3, 15);
    const followup = AdoptionFollowup.createInitial({
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_adocao: Date.UTC(2026, 0, 15),
    });

    expect(() =>
      followup.registerContact({
        status: "contatado",
        resultado: "   ",
        now,
      }),
    ).toThrow(/Informe a observação do contato/i);

    followup.registerContact({
      status: "contatado",
      resultado: "Contato realizado",
      now,
    });

    expect(() =>
      followup.registerContact({
        status: "contatado",
        resultado: "Tentando novamente",
        now: now + 1000,
      }),
    ).toThrow(/já foi encerrado/i);
  });

  it("reidrata a partir do documento mantendo todos os campos", () => {
    const doc = {
      dog_id: dogId,
      pessoa_id: pessoaId,
      occurrence_id_adocao: occurrenceIdAdocao,
      data_prevista: 5000,
      sequencia: 3,
      status: "sem_resposta" as const,
      tentativas: 2,
      ultima_tentativa_em: 4500,
      resultado: "Sem resposta",
      notificado_em: 4000,
      ocorrencia_visita_id: visitOccurrenceId,
    };

    const followup = AdoptionFollowup.fromDocument(doc);
    expect(followup.toDocument()).toEqual(doc);
  });
});
