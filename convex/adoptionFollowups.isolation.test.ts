/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { test } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { assertIsolationContract, type Probe } from "./isolationContract";
import { seedTwoOrganizations } from "./testHelpers";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

/**
 * `adoptionFollowups` (issue #42). Prova que a fila de acompanhamento
 * pós-adoção respeita o isolamento entre ONGs: membros de uma ONG não
 * conseguem listar, abrir ou alterar acompanhamentos de outra.
 *
 * A checagem de autorização em `list` e `get` passa por `getAdoptionOwner`,
 * que compara `owner.organizacao === actor.organizacao` — o campo texto-livre
 * herdado do modelo single-tenant. O harness garante que as duas ONGs tenham
 * nomes distintos (ver comentário em `testHelpers.ts` linha 176).
 */

type FollowupTarget = {
  followupId: Id<"adoption_followups">;
  dogId: Id<"dogs">;
  pessoaId: Id<"people">;
  occurrenceId: Id<"occurrences">;
};

test("adoptionFollowups respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();

  const { a, b } = await seedTwoOrganizations<FollowupTarget>(
    t,
    async (ctx, organizationId, adminId) => {
      // Cria um cão e uma pessoa na ONG, depois insere um followup diretamente
      // para não depender do fluxo completo de adoção neste teste de camada.
      const dogId = await ctx.db.insert("dogs", {
        organization_id: organizationId,
        nome: "Cão Followup",
        sexo: "macho",
        porte: "medio",
        castrado: true,
        vacinas_em_dia: true,
        status_atual: "adotado",
        criado_em: now,
      });

      const pessoaId = await ctx.db.insert("people", {
        organization_id: organizationId,
        nome_completo: "Tutor Followup",
        papeis: ["tutor"],
        criado_em: now,
      });

      // Tipo de ocorrência auxiliar inserido diretamente — o isolation test
      // não está testando o fluxo de adoção em si, apenas o isolamento dos
      // registros de followup entre ONGs.
      const occurrenceTypeId = await ctx.db.insert("occurrence_types", {
        organization_id: organizationId,
        nome: "Adoção",
        categoria: "adocao",
        requer_foto: false,
        gravidade_padrao: "info",
        ativo: true,
        criado_em: now,
      });

      const occurrenceId = await ctx.db.insert("occurrences", {
        organization_id: organizationId,
        dog_id: dogId,
        pessoa_id: pessoaId,
        occurrence_type_id: occurrenceTypeId,
        gravidade: "info",
        data_ocorrencia: now,
        descricao: "Adoção de isolamento",
        registrado_por: adminId,
        atribuivel_a_pessoa: false,
        criado_em: now,
      });

      const followupId = await ctx.db.insert("adoption_followups", {
        organization_id: organizationId,
        dog_id: dogId,
        pessoa_id: pessoaId,
        occurrence_id_adocao: occurrenceId,
        data_prevista: now + 90 * 24 * 60 * 60 * 1000,
        sequencia: 1,
        status: "pendente",
        tentativas: 0,
        criado_em: now,
        criado_por: adminId,
      });

      return { followupId, dogId, pessoaId, occurrenceId };
    },
  );

  // Id validamente formatado que nunca existiu — cria e apaga para reutilizar o formato
  const missingFollowupId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("adoption_followups", {
      organization_id: a.organizationId,
      dog_id: a.extra.dogId,
      pessoa_id: a.extra.pessoaId,
      occurrence_id_adocao: a.extra.occurrenceId,
      data_prevista: now,
      sequencia: 99,
      status: "pendente",
      tentativas: 0,
      criado_em: now,
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<FollowupTarget>[] = [
    {
      name: "adoptionFollowups.list",
      form: "does-not-list",
      call: (client) =>
        client.query(api.adoptionFollowups.list, {
          paginationOpts: { numItems: 50, cursor: null },
          agora: now,
        }),
      resultIds: (result) =>
        (result as { page: { _id: string }[] }).page.map((item) => item._id),
    },
    {
      name: "adoptionFollowups.get",
      form: "does-not-open",
      call: (client, target) =>
        client.query(api.adoptionFollowups.get, {
          followupId: target.followupId,
          agora: now,
        }),
    },
    {
      name: "adoptionFollowups.registerContact",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.adoptionFollowups.registerContact, {
          followupId: target.followupId,
          status: "contatado",
          resultado: "Tentativa de alteração cross-ONG",
        }),
    },
  ];

  await assertIsolationContract<FollowupTarget>(t, {
    domain: "adoptionFollowups",
    actor: a.adminId,
    ownTarget: a.extra,
    otherOrgTarget: b.extra,
    missingTarget: {
      followupId: missingFollowupId,
      dogId: a.extra.dogId,
      pessoaId: a.extra.pessoaId,
      occurrenceId: a.extra.occurrenceId,
    },
    targetId: (target) => target.followupId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const followup = await ctx.db.get("adoption_followups", b.extra.followupId);
        return followup
          ? { status: followup.status, tentativas: followup.tentativas }
          : null;
      }),
  });
});
