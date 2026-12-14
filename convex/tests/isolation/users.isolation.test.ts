import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { afterAll, beforeAll, test, vi } from "vitest";

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: () => Promise.resolve({ data: { id: "test-email-id" }, error: null }),
    };
  },
}));

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import { insertMembership } from "../../lib/memberships";
import schema from "../../schema";
import { seedTwoOrganizations } from "../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

/**
 * Equipe — convites e vínculos — sob o contrato de isolamento (#18, ADR 0001).
 *
 * O domínio tem uma particularidade que nenhum outro tem: a **conta é global**
 * e o vínculo é que pertence à ONG. Por isso a fronteira aqui não separa
 * contas, e sim vínculos — e a sonda que mais importa é a última, sobre o
 * formulário de convite. Convidar é uma operação que o coordenador da ONG A
 * tem direito de fazer sobre qualquer e-mail, inclusive o de quem já usa a
 * plataforma noutra ONG; o que ela não pode é *responder diferente* nos dois
 * casos, senão o formulário vira sondagem de quem tem conta (#20).
 */

type TeamTarget = {
  userId: Id<"users">;
  email: string;
};

const EMAIL_INEXISTENTE = "ninguem@ong.local";

type Cobaia = { userId: Id<"users">; email: string };

test("equipe respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);

  // Um membro comum por ONG, alvo das sondas. O admin do harness não serve:
  // desativá-lo derrubaria a última conta com acesso à Equipe, e o que a sonda
  // mediria seria essa guarda, não o isolamento.
  const { a, b } = await seedTwoOrganizations<Cobaia>(
    t,
    async (ctx, organizationId) => {
      const organization = await ctx.db.get("organizations", organizationId);
      const email = `cobaia-${organization!.slug}@ong.local`;
      const userId = await ctx.db.insert("users", {
        nome: `Cobaia ${organization!.nome}`,
        name: `Cobaia ${organization!.nome}`,
        email,
        organizacao: organization!.nome,
        telefone: "53 3222-0000",
        ativo: true,
        ultimo_acesso_em: Date.now(),
        criado_em: Date.now() - 1,
      });
      await insertMembership(ctx, {
        user_id: userId,
        organization_id: organizationId,
        permissions: ["dogs.read"],
      });
      return { userId, email };
    },
  );

  // Uma conta validamente formatada que nunca existiu: cria e apaga, para ter
  // o formato de `Id<"users">` sem o documento existir.
  const missingUserId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("users", {
      nome: "Conta Apagada",
      name: "Conta Apagada",
      email: EMAIL_INEXISTENTE,
      organizacao: "Nenhuma",
      ativo: true,
      criado_em: Date.now(),
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<TeamTarget>[] = [
    {
      name: "users.list",
      form: "does-not-list",
      call: (client) =>
        client.query(api.users.list, {
          paginationOpts: { numItems: 50, cursor: null },
        }),
      resultIds: (result) =>
        (result as { page: { _id: string }[] }).page.map((user) => user._id),
    },
    {
      name: "users.get",
      form: "does-not-open",
      call: (client, target) => client.query(api.users.get, { userId: target.userId }),
    },
    {
      name: "users.updatePermissions",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.users.updatePermissions, {
          userId: target.userId,
          permissions: ["dogs.read", "dogs.edit"],
        }),
    },
    {
      name: "users.setVeterinario",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.users.setVeterinario, {
          userId: target.userId,
          veterinario: true,
        }),
    },
    // A escrita que espelha a leitura de cima (#88): enquanto o vínculo está
    // pendente, a ficha esconde a marcação de veterinário da conta global — e
    // a ONG A também não pode gravá-la, senão o efeito aparece na ONG B, onde
    // a pessoa de fato está. O convite vem antes para o vínculo pendente
    // existir; no alvo próprio ele é ignorado, porque a cobaia já é da equipe.
    {
      name: "users.setVeterinario com vínculo pendente",
      form: "does-not-alter",
      call: async (client, target) => {
        await client.action(api.users.invite, {
          nome: "Convite da ONG A",
          email: target.email,
          organizacao: "ONG A",
          permissions: ["dogs.read"],
        });
        return await client.mutation(api.users.setVeterinario, {
          userId: target.userId,
          veterinario: true,
        });
      },
    },
    {
      name: "users.deactivate",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.users.deactivate, { userId: target.userId }),
    },
    // A quarta forma aplicada ao convite. Convidar o e-mail de quem já é da
    // ONG B é legítimo — é assim que alguém atua em duas ONGs (#21) — e tem
    // que terminar exatamente como convidar um e-mail que ninguém usa. É a
    // última da tabela de propósito: ela cria um vínculo pendente na ONG A
    // para a conta da ONG B, e as sondas anteriores medem justamente a
    // ausência desse vínculo.
    {
      name: "users.invite (existência da conta)",
      form: "does-not-reveal",
      call: (client, target) =>
        client.action(api.users.invite, {
          nome: "Convite da ONG A",
          email: target.email,
          organizacao: "ONG A",
          permissions: ["dogs.read"],
        }),
    },
    // A mesma forma, um passo adiante: o convite responde igual, mas cria um
    // vínculo pendente que a listagem da equipe mostra. Enquanto a pessoa não
    // aceita, a ficha só pode ter o que a ONG A digitou — com a conta global
    // da ONG B por trás, ela entregaria nome real e último acesso.
    {
      name: "users.list + users.get depois do convite",
      form: "does-not-reveal",
      call: async (client, target) => {
        const antes = Date.now();
        await client.action(api.users.invite, {
          nome: "Convite da ONG A",
          email: target.email,
          organizacao: "ONG A",
          telefone: "53 99999-0000",
          permissions: ["dogs.read"],
        });
        const lista = await client.query(api.users.list, {
          paginationOpts: { numItems: 50, cursor: null },
        });
        const naLista = lista.page.find((ficha) => ficha.email === target.email);
        if (!naLista) {
          return null;
        }
        const aberta = await client.query(api.users.get, { userId: naLista._id });
        // O e-mail e o id variam com o alvo por construção; o instante só
        // importa em dizer se a ficha nasceu do convite ou antes dele.
        const semAlvo = (ficha: typeof naLista) => ({
          ...ficha,
          _id: "<id>",
          email: "<email>",
          criado_em: ficha.criado_em >= antes ? "<do convite>" : "<anterior>",
        });
        return { naLista: semAlvo(naLista), aberta: semAlvo(aberta) };
      },
    },
  ];

  await assertIsolationContract<TeamTarget>(t, {
    domain: "users",
    actor: a.adminId,
    ownTarget: { userId: a.extra.userId, email: a.extra.email },
    otherOrgTarget: { userId: b.extra.userId, email: b.extra.email },
    missingTarget: { userId: missingUserId, email: EMAIL_INEXISTENTE },
    targetId: (target) => target.userId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const user = await ctx.db.get("users", b.extra.userId);
        const membership = await ctx.db
          .query("memberships")
          .withIndex("by_user_and_organization", (q) =>
            q.eq("user_id", b.extra.userId).eq("organization_id", b.organizationId),
          )
          .unique();
        return {
          conta: user
            ? { ativo: user.ativo, veterinario: user.veterinario ?? false }
            : null,
          vinculo: membership
            ? {
                permissions: membership.permissions,
                ativo: membership.ativo,
                aceite: membership.aceite,
              }
            : null,
        };
      }),
  });
});

const originalEmailEnv = {
  apiKey: process.env.RESEND_API_KEY,
  fromEmail: process.env.RESEND_FROM_EMAIL,
  siteUrl: process.env.SITE_URL,
};

beforeAll(() => {
  process.env.RESEND_API_KEY = "test-resend-api-key";
  process.env.RESEND_FROM_EMAIL = "OOPA <test@example.com>";
  process.env.SITE_URL = "https://oopa.example.com";
});

afterAll(() => {
  for (const [key, value] of Object.entries({
    RESEND_API_KEY: originalEmailEnv.apiKey,
    RESEND_FROM_EMAIL: originalEmailEnv.fromEmail,
    SITE_URL: originalEmailEnv.siteUrl,
  })) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});
