import { defineTestModules } from "../../support/testModules";

import type * as AuthServer from "@convex-dev/auth/server";
import { convexTest, type TestConvex } from "convex-test";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

/**
 * Os e-mails enviados no teste. O token do convite so existe em claro dentro
 * do link — o banco guarda o hash —, entao o unico jeito honesto de percorrer
 * o fluxo como a pessoa convidada o percorre e ler o link daqui.
 */
const emailsEnviados = vi.hoisted(() => [] as { to: string; html: string }[]);

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: (payload: { to: string; html: string }) => {
        emailsEnviados.push(payload);
        return Promise.resolve({ data: { id: "test-email-id" }, error: null });
      },
    };
  },
}));

/**
 * Falhas do Convex Auth no meio do aceite: `antes` recusa sem criar a conta,
 * `depois` cria e lanca mesmo assim (o timeout que chega com o trabalho feito).
 */
const falhasDoCreateAccount = vi.hoisted(() => [] as ("antes" | "depois")[]);

vi.mock("@convex-dev/auth/server", async (importOriginal) => {
  const original = await importOriginal<typeof AuthServer>();
  return {
    ...original,
    createAccount: async (...args: Parameters<typeof original.createAccount>) => {
      const falha = falhasDoCreateAccount.shift();
      if (falha === "antes") {
        throw new Error("falha simulada do Convex Auth");
      }
      const result = await original.createAccount(...args);
      if (falha === "depois") {
        throw new Error("falha simulada do Convex Auth");
      }
      return result;
    },
  };
});

function tokenDoUltimoConvite(email: string): string {
  const enviado = [...emailsEnviados].reverse().find((item) => item.to === email);
  const token = enviado?.html.match(/\/accept-invite\/([^"]+)/)?.[1];
  if (!token) {
    throw new Error(`nenhum convite enviado para ${email}`);
  }
  return token;
}

import { api, internal } from "../../../_generated/api";
import type { Id } from "../../../_generated/dataModel";
import type { MutationCtx } from "../../../_generated/server";
import { hashToken, INVITE_TTL_MS, RESET_TTL_MS } from "../../../lib/tokens";
import {
  getMembership,
  insertMembership,
  resolveMembershipPermissions,
} from "../../../lib/memberships";
import { insertOrganization } from "../../../lib/organizations";
import schema from "../../../schema";
import {
  asUser,
  ensureTestOrganization,
  seedAdmin,
  seedOrganization,
  seedUser,
} from "../../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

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
  if (originalEmailEnv.apiKey === undefined) {
    delete process.env.RESEND_API_KEY;
  } else {
    process.env.RESEND_API_KEY = originalEmailEnv.apiKey;
  }

  if (originalEmailEnv.fromEmail === undefined) {
    delete process.env.RESEND_FROM_EMAIL;
  } else {
    process.env.RESEND_FROM_EMAIL = originalEmailEnv.fromEmail;
  }

  if (originalEmailEnv.siteUrl === undefined) {
    delete process.env.SITE_URL;
  } else {
    process.env.SITE_URL = originalEmailEnv.siteUrl;
  }
});

test("convite valido cria usuario inativo e token", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Novo Usuario",
      email: "novo@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
  });

  const users = await t.run(async (ctx) => {
    return await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "novo@ong.local"))
      .unique();
  });

  expect(users?.ativo).toBe(false);

  const membership = await t.run(async (ctx) => {
    return await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", users!._id))
      .unique();
  });

  expect(membership?.permissions).toEqual(["dogs.read"]);
});

test("convite copia o modelo da ONG com os ajustes feitos antes do envio", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  const templateId = await asUser(t, adminId, async (client) =>
    client.mutation(api.permissionTemplates.create, {
      nome: "Cuidador",
      descricao: "Acesso aos animais",
      permissions: ["dogs.read"],
    }),
  );

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Nova Cuidadora",
      email: "cuidadora-modelo@ong.local",
      organizacao: "ONG OOPA",
      permissionTemplateId: templateId,
      // Ajuste feito no formulário depois de selecionar o modelo.
      permissions: ["dogs.read", "people.read"],
    });

    // O vínculo guarda uma cópia. Alterar o modelo depois não pode alcançá-lo.
    await client.mutation(api.permissionTemplates.update, {
      templateId,
      nome: "Cuidador",
      descricao: "Modelo alterado depois do convite",
      permissions: ["dogs.edit"],
    });
  });

  const permissions = await t.run(async (ctx) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "cuidadora-modelo@ong.local"))
      .unique();
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", user!._id))
      .unique();
    return membership?.permissions;
  });

  expect(permissions).toEqual(["dogs.read", "people.read"]);
});

test("convite não aceita modelo de permissão de outra ONG", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const foreignTemplateId = await t.run(async (ctx) => {
    const organizationId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha-modelo",
    });
    return await ctx.db.insert("permission_templates", {
      organization_id: organizationId,
      nome: "Modelo Vizinho",
      descricao: "Não pertence à ONG ativa",
      permissions: ["dogs.read"],
      ativo: true,
      criado_em: Date.now(),
    });
  });

  await expect(
    asUser(t, adminId, async (client) =>
      client.action(api.users.invite, {
        nome: "Pessoa Teste",
        email: "modelo-alheio@ong.local",
        organizacao: "ONG OOPA",
        permissionTemplateId: foreignTemplateId,
        permissions: ["dogs.read"],
      }),
    ),
  ).rejects.toThrow(/não encontrad/i);

  const user = await t.run(async (ctx) =>
    ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "modelo-alheio@ong.local"))
      .unique(),
  );
  expect(user).toBeNull();
});

test("convite a quem ja esta na equipe responde igual e nao altera o vinculo", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const membroId = await seedUser(t, {
    nome: "Membro Ativo",
    email: "membro@ong.local",
    permissions: ["dogs.read"],
  });

  const respostas = await asUser(t, adminId, async (client) => {
    const aQuemJaEstaNaEquipe = await client.action(api.users.invite, {
      nome: "Membro Ativo",
      email: "membro@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.edit", "people.edit"],
    });
    const aEmailSemConta = await client.action(api.users.invite, {
      nome: "Ninguem Ainda",
      email: "ninguem@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
    return { aQuemJaEstaNaEquipe, aEmailSemConta };
  });

  // A quarta forma aplicada ao formulario de convite: se a resposta diferir, o
  // coordenador descobre quem usa a plataforma sem receber registro nenhum.
  expect(respostas.aQuemJaEstaNaEquipe).toEqual(respostas.aEmailSemConta);

  const estado = await t.run(async (ctx) => {
    const vinculo = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", membroId))
      .unique();
    const convites = await ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q
          .eq("organization_id", vinculo!.organization_id)
          .eq("email", "membro@ong.local"),
      )
      .collect();
    return { permissions: vinculo?.permissions, convites: convites.length };
  });

  expect(estado.permissions).toEqual(["dogs.read"]);
  expect(estado.convites).toBe(0);
});

test("convite ignorado a quem ja esta na equipe fica na trilha de auditoria", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await seedUser(t, {
    nome: "Membro Ativo",
    email: "membro@ong.local",
    permissions: ["dogs.read"],
  });

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Membro Ativo",
      email: "membro@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
  });

  const acoes = await t.run(async (ctx) => {
    const logs = await ctx.db.query("audit_logs").collect();
    return logs.map((log) => log.action);
  });

  expect(acoes).toContain("users.invite_ignored");
});

test("createInvite que perde a corrida para quem ja entrou na equipe nao lanca", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await seedUser(t, {
    nome: "Membro Ativo",
    email: "membro@ong.local",
    permissions: ["dogs.read"],
  });

  // Entre `resolveInviteTarget` e esta mutation a pessoa entrou na equipe: e o
  // estado que ela encontra.
  const criado = await t
    .run(async (ctx) => ensureTestOrganization(ctx))
    .then((organizationId) =>
      t.mutation(internal.users.createInvite, {
        nome: "Membro Ativo",
        email: "membro@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.edit"],
        token: "token-da-corrida",
        actorId: adminId,
        organizationId,
      }),
    );

  expect(criado).toBe(false);
  const { convites, acoes } = await t.run(async (ctx) => ({
    convites: await ctx.db.query("user_invites").collect(),
    acoes: (await ctx.db.query("audit_logs").collect()).map((log) => log.action),
  }));
  expect(convites).toHaveLength(0);
  expect(acoes).toContain("users.invite_ignored");
});

test("reconvite de conta que nunca aceitou reemite o token", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Convidado",
      email: "reconvite@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
    await client.action(api.users.invite, {
      nome: "Convidado",
      email: "reconvite@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.edit"],
    });
  });

  const estado = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    const convidado = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "reconvite@ong.local"))
      .unique();
    const convites = await ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q.eq("organization_id", organizationId).eq("email", "reconvite@ong.local"),
      )
      .collect();
    const vinculos = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", convidado!._id))
      .collect();
    return {
      ativo: convidado?.ativo,
      convites: convites.length,
      vinculos: vinculos.length,
      permissions: vinculos[0]?.permissions,
    };
  });

  // A conta convidada segue inativa, o vinculo continua unico e as permissoes
  // sao as do ultimo convite — o token novo e o unico caminho quando o
  // anterior expira ou o e-mail se perde.
  expect(estado.ativo).toBe(false);
  expect(estado.convites).toBe(2);
  expect(estado.vinculos).toBe(1);
  expect(estado.permissions).toEqual(["dogs.edit"]);
});

test("reconvidar invalida o link anterior da mesma pessoa naquela ONG", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const convidar = () =>
    asUser(t, adminId, (client) =>
      client.action(api.users.invite, {
        nome: "Convidado",
        email: "reconvite@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.read"],
      }),
    );

  await convidar();
  const tokenVelho = tokenDoUltimoConvite("reconvite@ong.local");
  await convidar();
  const tokenNovo = tokenDoUltimoConvite("reconvite@ong.local");

  // So o link mais recente vale: o anterior, encaminhado ou vazado, nao
  // conclui aceite nenhum.
  expect(
    (await t.query(api.users.getInvitePreview, { token: tokenVelho })).status,
  ).toBe("used");
  await expect(
    t.action(api.users.acceptInvite, {
      token: tokenVelho,
      password: "senha-do-link-velho",
    }),
  ).rejects.toThrow();
  expect((await t.query(api.users.getInvitePreview, { token: tokenNovo })).status).toBe(
    "valid",
  );
});

test("link anterior ao reconvite nao reativa quem saiu da equipe depois do aceite", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const convidar = () =>
    asUser(t, adminId, (client) =>
      client.action(api.users.invite, {
        nome: "Convidado",
        email: "reconvite@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.read"],
      }),
    );

  await convidar();
  const tokenVelho = tokenDoUltimoConvite("reconvite@ong.local");
  await convidar();
  await t.action(api.users.acceptInvite, {
    token: tokenDoUltimoConvite("reconvite@ong.local"),
    password: "senha-da-pessoa",
  });

  const convidadoId = await t.run(async (ctx) => {
    const conta = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "reconvite@ong.local"))
      .unique();
    return conta!._id;
  });
  await asUser(t, adminId, (client) =>
    client.mutation(api.users.deactivate, { userId: convidadoId }),
  );

  await expect(
    t.action(api.users.acceptInvite, {
      token: tokenVelho,
      password: "senha-do-link-velho",
    }),
  ).rejects.toThrow();
  const permissions = await t.run(async (ctx) =>
    resolveMembershipPermissions(ctx, convidadoId, await ensureTestOrganization(ctx)),
  );
  expect(permissions).toEqual([]);
});

test("convite cujo vinculo foi desligado nao liga a conta", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await asUser(t, adminId, (client) =>
    client.action(api.users.invite, {
      nome: "Convidado",
      email: "desligado@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    }),
  );

  // Um link em aberto com o vinculo ja desligado — o que sobra de convites
  // anteriores a revogacao no reconvite. Aceita-lo ligaria a conta sem
  // vinculo nenhum que valha.
  const convidadoId = await t.run(async (ctx) => {
    const conta = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "desligado@ong.local"))
      .unique();
    const vinculo = await getMembership(
      ctx,
      conta!._id,
      await ensureTestOrganization(ctx),
    );
    await ctx.db.patch(vinculo!._id, { ativo: false });
    return conta!._id;
  });

  await expect(
    t.action(api.users.acceptInvite, {
      token: tokenDoUltimoConvite("desligado@ong.local"),
      password: "senha-da-pessoa",
    }),
  ).rejects.toThrow();
  const conta = await t.run((ctx) => ctx.db.get("users", convidadoId));
  expect(conta?.ativo).toBe(false);
});

test("convite de outra ONG em aberto depois do primeiro aceite nao pede nem troca a senha", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const { vizinhaId, gerenteId } = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const gerenteId = await ctx.db.insert("users", {
      nome: "Gerente Vizinha",
      name: "Gerente Vizinha",
      email: "gerente@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: gerenteId,
      organization_id: vizinhaId,
      permissions: ["users.invite"],
    });
    return { vizinhaId, gerenteId };
  });

  // Os dois convites saem antes de qualquer aceite: os dois nascem dizendo
  // "crie sua senha", porque a conta ainda nao tinha uma.
  for (const [atorId, organizacao] of [
    [adminId, "ONG OOPA"],
    [gerenteId, "ONG Vizinha"],
  ] as const) {
    await asUser(t, atorId, (client) =>
      client.action(api.users.invite, {
        nome: "Dani",
        email: "dani@ong.local",
        organizacao,
        permissions: ["dogs.read"],
      }),
    );
  }
  const [linkOopa, linkVizinha] = emailsEnviados
    .filter((item) => item.to === "dani@ong.local")
    .slice(-2)
    .map((item) => item.html.match(/\/accept-invite\/([^"]+)/)![1]);

  await t.action(api.users.acceptInvite, {
    token: linkOopa,
    password: "senha-da-dani",
  });
  const senhaDaDani = () =>
    t.run(async (ctx) =>
      (
        await ctx.db
          .query("authAccounts")
          .withIndex("providerAndAccountId", (q) =>
            q.eq("provider", "password").eq("providerAccountId", "dani@ong.local"),
          )
          .collect()
      ).map((credencial) => credencial.secret),
    );
  const antes = await senhaDaDani();

  // Depois do primeiro aceite a conta ja tem senha e uma ONG que vale: o
  // outro link so efetiva o vinculo, e a senha que chegar nele e ignorada.
  const preview = await t.query(api.users.getInvitePreview, { token: linkVizinha });
  expect(preview.status === "valid" && preview.conta_existente).toBe(true);
  await t.action(api.users.acceptInvite, {
    token: linkVizinha,
    password: "senha-de-quem-achou-o-link",
  });

  expect(await senhaDaDani()).toEqual(antes);
  const permissoesVizinha = await t.run(async (ctx) => {
    const conta = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "dani@ong.local"))
      .unique();
    return await resolveMembershipPermissions(ctx, conta!._id, vizinhaId);
  });
  expect(permissoesVizinha).toEqual(["dogs.read"]);
});

/**
 * A mesma pessoa convidada pela ONG OOPA e pela Vizinha antes de qualquer
 * aceite — os dois links nascem pedindo senha —, e o da OOPA aceito.
 */
async function aceitaOopaComConviteDaVizinhaEmAberto(
  t: TestConvex<typeof schema>,
  email: string,
) {
  const adminId = await seedAdmin(t);
  const gerenteId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const gerenteId = await ctx.db.insert("users", {
      nome: "Gerente Vizinha",
      name: "Gerente Vizinha",
      email: "gerente@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: gerenteId,
      organization_id: vizinhaId,
      permissions: ["users.invite"],
    });
    return gerenteId;
  });

  for (const [atorId, organizacao] of [
    [adminId, "ONG OOPA"],
    [gerenteId, "ONG Vizinha"],
  ] as const) {
    await asUser(t, atorId, (client) =>
      client.action(api.users.invite, {
        nome: "Convidado",
        email,
        organizacao,
        permissions: ["dogs.read"],
      }),
    );
  }
  const [linkOopa, linkVizinha] = emailsEnviados
    .filter((item) => item.to === email)
    .slice(-2)
    .map((item) => item.html.match(/\/accept-invite\/([^"]+)/)![1]);

  await t.action(api.users.acceptInvite, {
    token: linkOopa,
    password: "senha-escolhida",
  });
  const userId = await t.run(async (ctx) => {
    const conta = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .unique();
    return conta!._id;
  });
  const senha = () =>
    t.run(async (ctx) =>
      (
        await ctx.db
          .query("authAccounts")
          .withIndex("providerAndAccountId", (q) =>
            q.eq("provider", "password").eq("providerAccountId", email),
          )
          .collect()
      ).map((credencial) => credencial.secret),
    );
  return { adminId, userId, linkVizinha, senha };
}

test("convite de outra ONG em aberto nao troca a senha de quem ja aceitou e saiu da equipe", async () => {
  const t = convexTest(schema, modules);
  const { adminId, userId, linkVizinha, senha } =
    await aceitaOopaComConviteDaVizinhaEmAberto(t, "edu@ong.local");
  // Sai da unica equipe em que entrou, e a plataforma desativa a conta: nenhum
  // vinculo vale, mas a senha continua sendo a que ele escolheu.
  await asUser(t, adminId, (client) =>
    client.mutation(api.users.deactivate, { userId }),
  );
  await t.run((ctx) => ctx.db.patch(userId, { ativo: false }));
  const antes = await senha();

  const preview = await t.query(api.users.getInvitePreview, { token: linkVizinha });
  expect(preview.status === "valid" && preview.conta_existente).toBe(true);
  await t.action(api.users.acceptInvite, {
    token: linkVizinha,
    password: "senha-de-quem-achou-o-link",
  });

  expect(await senha()).toEqual(antes);
  // A desativacao e da plataforma; aceitar o vinculo de uma ONG nao a desfaz.
  expect((await t.run((ctx) => ctx.db.get("users", userId)))?.ativo).toBe(false);
});

test("convite de outra ONG em aberto nao troca a senha de quem teve o unico vinculo reconvidado", async () => {
  const t = convexTest(schema, modules);
  const { adminId, userId, linkVizinha, senha } =
    await aceitaOopaComConviteDaVizinhaEmAberto(t, "fabi@ong.local");
  // Desligada e reconvidada pela OOPA, o unico vinculo volta a pendente — mas
  // ja foi aceito uma vez, e a senha e dela.
  await asUser(t, adminId, (client) =>
    client.mutation(api.users.deactivate, { userId }),
  );
  await asUser(t, adminId, (client) =>
    client.action(api.users.invite, {
      nome: "Convidado",
      email: "fabi@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    }),
  );
  const antes = await senha();

  const preview = await t.query(api.users.getInvitePreview, { token: linkVizinha });
  expect(preview.status === "valid" && preview.conta_existente).toBe(true);
  await t.action(api.users.acceptInvite, {
    token: linkVizinha,
    password: "senha-de-quem-achou-o-link",
  });
  expect(await senha()).toEqual(antes);
});

test("aceitar o segundo convite de conta que nunca aceitou deixa a pessoa entrar", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    for (const permissions of [["dogs.read"], ["dogs.edit"]] as const) {
      await client.action(api.users.invite, {
        nome: "Convidado",
        email: "reconvite@ong.local",
        organizacao: "ONG OOPA",
        permissions: [...permissions],
      });
    }
  });

  // A conta existe desde o primeiro convite, mas nunca ganhou senha: o segundo
  // convite ainda precisa pedir uma.
  const token = tokenDoUltimoConvite("reconvite@ong.local");
  const preview = await t.query(api.users.getInvitePreview, { token });
  expect(preview.status === "valid" && preview.conta_existente).toBe(false);

  await t.action(api.users.acceptInvite, { token, password: "senha-da-pessoa" });

  const { conta, credenciais, permissions } = await t.run(async (ctx) => {
    const conta = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "reconvite@ong.local"))
      .unique();
    const credenciais = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) =>
        q.eq("provider", "password").eq("providerAccountId", "reconvite@ong.local"),
      )
      .collect();
    const permissions = await resolveMembershipPermissions(
      ctx,
      conta!._id,
      await ensureTestOrganization(ctx),
    );
    return { conta, credenciais, permissions };
  });

  expect(conta?.ativo).toBe(true);
  expect(credenciais).toHaveLength(1);
  expect(permissions).toEqual(["dogs.edit"]);
});

test("reconvidar pessoa desativada so da vinculo depois do aceite, e o aceite a deixa entrar", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const brunoId = await seedUser(t, {
    nome: "Bruno",
    email: "bruno@ong.local",
    permissions: ["dogs.read"],
  });
  await t.run(async (ctx) => {
    await ctx.db.insert("authAccounts", {
      userId: brunoId,
      provider: "password",
      providerAccountId: "bruno@ong.local",
      secret: "hash-da-senha-do-bruno",
    });
  });

  // Sai da equipe: so o vinculo cai, a conta segue ativa (issue #22), e o
  // reconvite nao pode valer antes do aceite so por isso.
  await asUser(t, adminId, async (client) => {
    await client.mutation(api.users.deactivate, { userId: brunoId });
    await client.action(api.users.invite, {
      nome: "Bruno",
      email: "bruno@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.edit"],
    });
  });

  const antesDoAceite = await t.run(async (ctx) =>
    resolveMembershipPermissions(ctx, brunoId, await ensureTestOrganization(ctx)),
  );
  expect(antesDoAceite).toEqual([]);

  const token = tokenDoUltimoConvite("bruno@ong.local");
  const preview = await t.query(api.users.getInvitePreview, { token });
  expect(preview.status === "valid" && preview.conta_existente).toBe(true);

  await t.action(api.users.acceptInvite, { token });

  const depois = await t.run(async (ctx) => ({
    conta: await ctx.db.get("users", brunoId),
    permissions: await resolveMembershipPermissions(
      ctx,
      brunoId,
      await ensureTestOrganization(ctx),
    ),
  }));
  expect(depois.conta?.ativo).toBe(true);
  expect(depois.permissions).toEqual(["dogs.edit"]);
});

test("a pessoa convidada define a propria senha e o token vale uma vez", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Convidada",
      email: "convidada@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
  });

  const token = tokenDoUltimoConvite("convidada@ong.local");
  const preview = await t.query(api.users.getInvitePreview, { token });
  expect(preview.status).toBe("valid");
  expect(preview.status === "valid" && preview.conta_existente).toBe(false);

  // A senha e da pessoa: nenhum coordenador a escolhe, e a curta e recusada.
  await expect(
    t.action(api.users.acceptInvite, { token, password: "curta" }),
  ).rejects.toThrow(/8 caracteres/i);

  await t.action(api.users.acceptInvite, { token, password: "senha-da-pessoa" });

  const convidada = await t.run(
    async (ctx) =>
      await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", "convidada@ong.local"))
        .unique(),
  );
  expect(convidada?.ativo).toBe(true);
  expect(
    await t.run(
      async (ctx) =>
        await resolveMembershipPermissions(
          ctx,
          convidada!._id,
          await ensureTestOrganization(ctx),
        ),
    ),
  ).toEqual(["dogs.read"]);

  // Uma vez so: o mesmo link nao redefine a senha de quem ja entrou.
  expect((await t.query(api.users.getInvitePreview, { token })).status).toBe("used");
  await expect(
    t.action(api.users.acceptInvite, { token, password: "outra-senha" }),
  ).rejects.toThrow();
});

test.each(["antes", "depois"] as const)(
  "falha do Convex Auth %s de criar a conta nao queima o link do convite",
  async (falha) => {
    const t = convexTest(schema, modules);
    const adminId = await seedAdmin(t);

    await asUser(t, adminId, async (client) => {
      await client.action(api.users.invite, {
        nome: "Convidada",
        email: "convidada@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.read"],
      });
    });
    const token = tokenDoUltimoConvite("convidada@ong.local");

    falhasDoCreateAccount.push(falha);
    await expect(
      t.action(api.users.acceptInvite, { token, password: "primeira-senha" }),
    ).rejects.toThrow(/falha simulada/);

    // Credencial criada ou nao, a conta so liga na transacao final do aceite:
    // a tentativa que falhou nao a deixa ativa com o vinculo pendente.
    const contaNaFalha = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", "convidada@ong.local"))
        .unique(),
    );
    expect(contaNaFalha?.ativo).toBe(false);

    // O link segue valendo, e o mesmo link termina o aceite.
    expect((await t.query(api.users.getInvitePreview, { token })).status).toBe("valid");
    await t.action(api.users.acceptInvite, { token, password: "segunda-senha" });

    const { conta, credenciais, permissions } = await t.run(async (ctx) => {
      const conta = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", "convidada@ong.local"))
        .unique();
      return {
        conta,
        credenciais: await ctx.db
          .query("authAccounts")
          .withIndex("providerAndAccountId", (q) =>
            q.eq("provider", "password").eq("providerAccountId", "convidada@ong.local"),
          )
          .collect(),
        permissions: await resolveMembershipPermissions(
          ctx,
          conta!._id,
          await ensureTestOrganization(ctx),
        ),
      };
    });

    expect(conta?.ativo).toBe(true);
    expect(credenciais).toHaveLength(1);
    expect(permissions).toEqual(["dogs.read"]);
    expect((await t.query(api.users.getInvitePreview, { token })).status).toBe("used");
  },
  15_000,
);

test("convite falha sem email configurado e nao cria usuario", async () => {
  const t = convexTest(schema, modules);
  const organizationId = await seedOrganization(t);
  const adminId = await seedAdmin(t);
  const originalApiKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;

  try {
    await expect(
      asUser(t, adminId, async (client) => {
        await client.action(api.users.invite, {
          nome: "Sem Email",
          email: "sem-email@ong.local",
          organizacao: "ONG OOPA",
          permissions: ["dogs.read"],
        });
      }),
    ).rejects.toThrow(/RESEND_API_KEY/i);
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  }

  const user = await t.run(
    async (ctx) =>
      await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", "sem-email@ong.local"))
        .unique(),
  );
  const invite = await t.run(
    async (ctx) =>
      await ctx.db
        .query("user_invites")
        .withIndex("by_organization_and_email", (q) =>
          q.eq("organization_id", organizationId).eq("email", "sem-email@ong.local"),
        )
        .unique(),
  );

  expect(user).toBeNull();
  expect(invite).toBeNull();
});

test("sem email configurado, convidar quem ja esta na equipe falha igual a convidar e-mail sem conta", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await seedUser(t, {
    nome: "Membro Ativo",
    email: "membro@ong.local",
    permissions: ["dogs.read"],
  });
  const originalApiKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;

  const erroAo = (email: string) =>
    asUser(t, adminId, (client) =>
      client.action(api.users.invite, {
        nome: "Alguem",
        email,
        organizacao: "ONG OOPA",
        permissions: ["dogs.read"],
      }),
    ).then(
      () => "sem erro",
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );

  try {
    const aQuemJaEstaNaEquipe = await erroAo("membro@ong.local");
    const aEmailSemConta = await erroAo("ninguem@ong.local");

    // Um "sucesso" so para quem ja esta na equipe diria que aquele e-mail e dela.
    expect(aQuemJaEstaNaEquipe).toMatch(/RESEND_API_KEY/);
    expect(aQuemJaEstaNaEquipe).toBe(aEmailSemConta);
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  }
});

test("token de convite expirado e reutilizado sao rejeitados", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();

  const { token, userId } = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    const userId = await ctx.db.insert("users", {
      nome: "Convidado",
      name: "Convidado",
      email: "convidado@ong.local",
      organizacao: "ONG OOPA",
      ativo: false,
      criado_em: now,
    });
    const token = "expired-token";
    await ctx.db.insert("user_invites", {
      organization_id: organizationId,
      user_id: userId,
      email: "convidado@ong.local",
      token_hash: await hashToken(token),
      expires_at: now - 1,
      criado_em: now,
      criado_por: userId,
    });
    return { token, userId };
  });

  await expect(
    t.query(internal.users.validateInviteToken, { token }),
  ).rejects.toThrow();

  const usedToken = "used-token";
  await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    await ctx.db.insert("user_invites", {
      organization_id: organizationId,
      user_id: userId,
      email: "convidado2@ong.local",
      token_hash: await hashToken(usedToken),
      expires_at: now + INVITE_TTL_MS,
      used_at: now,
      criado_em: now,
      criado_por: userId,
    });
  });

  await expect(
    t.query(internal.users.validateInviteToken, { token: usedToken }),
  ).rejects.toThrow();
});

test("usuario sem permissao nao pode convidar", async () => {
  const t = convexTest(schema, modules);
  const readerId = await seedUser(t, {
    nome: "Leitor",
    email: "leitor@ong.local",
    permissions: ["dogs.read"],
  });

  await expect(
    asUser(t, readerId, async (client) => {
      await client.action(api.users.invite, {
        nome: "Tentativa",
        email: "tentativa@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.read"],
      });
    }),
  ).rejects.toThrow();
});

test("nao permite remover a ultima conta com acesso a equipe", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await expect(
    asUser(t, adminId, async (client) => {
      await client.mutation(api.users.updatePermissions, {
        userId: adminId,
        permissions: ["dogs.read"],
      });
    }),
  ).rejects.toThrow(/ultima conta/i);
});

test("reset de senha cria token com expiracao curta", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();
  const userId = await t.run(async (ctx) => {
    return await ctx.db.insert("users", {
      nome: "Reset User",
      name: "Reset User",
      email: "reset@ong.local",
      organizacao: "ONG OOPA",
      ativo: true,
      criado_em: now,
    });
  });

  await t.mutation(api.users.requestPasswordReset, { email: "reset@ong.local" });

  const tokenRow = await t.run(async (ctx) => {
    return await ctx.db.query("password_reset_tokens").first();
  });

  expect(tokenRow?.user_id).toBe(userId);
  expect(tokenRow!.expires_at - tokenRow!.criado_em).toBe(RESET_TTL_MS);
});

test("usuario nao pode desativar a propria conta", async () => {
  const t = convexTest(schema, modules);
  const managerId = await seedUser(t, {
    nome: "Gestor",
    email: "gestor@ong.local",
    permissions: ["users.invite", "users.manage_permissions", "users.deactivate"],
  });

  await seedAdmin(t);

  await expect(
    asUser(t, managerId, async (client) => {
      await client.mutation(api.users.deactivate, { userId: managerId });
    }),
  ).rejects.toThrow(/propria conta/i);
});

test("list exige permissao de equipe", async () => {
  const t = convexTest(schema, modules);
  const readerId = await seedUser(t, {
    nome: "Sem equipe",
    email: "sem@ong.local",
    permissions: ["dogs.read"],
  });

  await expect(
    asUser(t, readerId, async (client) =>
      client.query(api.users.list, { paginationOpts: { numItems: 25, cursor: null } }),
    ),
  ).rejects.toThrow();

  const adminId = await seedAdmin(t);
  const list = await asUser(t, adminId, async (client) =>
    client.query(api.users.list, { paginationOpts: { numItems: 25, cursor: null } }),
  );
  expect(list.page.length).toBeGreaterThan(0);
});

test("permissao vem do vinculo, nao da conta", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, {
    nome: "Veterinaria",
    email: "vet@ong.local",
    permissions: ["dogs.read"],
  });

  const outraOng = await t.run(async (ctx) => {
    const organizationId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: ["dogs.read", "dogs.edit", "people.read"],
    });
    return organizationId;
  });

  const perfil = await asUser(t, userId, async (client) =>
    client.query(api.users.me, {}),
  );

  // A ONG ativa e a do vinculo mais antigo; o vinculo com a ONG vizinha existe
  // e nao vaza permissao para dentro da ONG em que a conta esta operando.
  expect(perfil?.permissions).toEqual(["dogs.read"]);
  expect(
    await t.run(
      async (ctx) => await resolveMembershipPermissions(ctx, userId, outraOng),
    ),
  ).toEqual(["dogs.read", "dogs.edit", "people.read"]);
});

test("organizacao do convite continua texto livre e nao vira ONG", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Bruno Agente",
      email: "agente@prefeitura.local",
      organizacao: "Prefeitura",
      permissions: ["dogs.read"],
    });
  });

  const { convidado, membership, organizacoes } = await t.run(async (ctx) => {
    const convidado = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "agente@prefeitura.local"))
      .unique();
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", convidado!._id))
      .unique();
    return {
      convidado,
      membership,
      organizacoes: await ctx.db.query("organizations").collect(),
    };
  });

  // "Prefeitura" e afiliacao institucional, nao ONG: nenhuma organizacao nova.
  expect(convidado?.organizacao).toBe("Prefeitura");
  expect(organizacoes).toHaveLength(1);
  expect(membership?.organization_id).toBe(organizacoes[0]._id);
});

test("conta existente pode ser convidada para uma segunda ONG", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const conviteId = await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Carla Agente",
      email: "carla@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
    return null;
  });
  expect(conviteId).toBeNull();
  // Conta existente e conta com credencial: Carla ja aceitou o convite da OOPA.
  await t.action(api.users.acceptInvite, {
    token: tokenDoUltimoConvite("carla@ong.local"),
    password: "senha-da-carla",
  });

  const carlaId = await t.run(async (ctx) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "carla@ong.local"))
      .unique();
    return user!._id;
  });

  // A segunda ONG, com o proprio gerente de equipe.
  const { vizinhaId, gerenteId } = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const gerenteId = await ctx.db.insert("users", {
      nome: "Gerente Vizinha",
      name: "Gerente Vizinha",
      email: "gerente@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: gerenteId,
      organization_id: vizinhaId,
      permissions: ["users.invite", "users.manage_permissions"],
    });
    return { vizinhaId, gerenteId };
  });

  await asUser(t, gerenteId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Carla Agente",
      email: "carla@ong.local",
      organizacao: "ONG Vizinha",
      permissions: ["dogs.read", "dogs.edit"],
    });
  });

  const { contas, vinculoVizinha, convite } = await t.run(async (ctx) => {
    const contas = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "carla@ong.local"))
      .collect();
    const vinculoVizinha = await ctx.db
      .query("memberships")
      .withIndex("by_user_and_organization", (q) =>
        q.eq("user_id", carlaId).eq("organization_id", vizinhaId),
      )
      .unique();
    const convite = await ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q.eq("organization_id", vizinhaId).eq("email", "carla@ong.local"),
      )
      .unique();
    return { contas, vinculoVizinha, convite };
  });

  // A conta e uma so; o que a segunda ONG ganha e o vinculo — pendente, porque
  // quem aceita e a pessoa.
  expect(contas).toHaveLength(1);
  expect(vinculoVizinha?.permissions).toEqual(["dogs.read", "dogs.edit"]);
  expect(vinculoVizinha?.aceite).toBe("pendente");
  expect(convite?.conta_existente).toBe(true);
});

test("aceitar convite de conta existente efetiva o vinculo sem criar senha", async () => {
  const t = convexTest(schema, modules);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read"],
  });

  const token = "token-segunda-ong";
  const vizinhaId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    await insertMembership(ctx, {
      user_id: carlaId,
      organization_id: vizinhaId,
      permissions: ["dogs.edit"],
      aceite: "pendente",
    });
    await ctx.db.insert("user_invites", {
      organization_id: vizinhaId,
      user_id: carlaId,
      email: "carla@ong.local",
      conta_existente: true,
      token_hash: await hashToken(token),
      expires_at: Date.now() + INVITE_TTL_MS,
      criado_em: Date.now(),
      criado_por: carlaId,
    });
    return vizinhaId;
  });

  const preview = await t.query(api.users.getInvitePreview, { token });
  expect(preview.status).toBe("valid");
  expect(preview.status === "valid" && preview.conta_existente).toBe(true);

  // Sem senha: a pessoa ja tem a dela.
  await t.action(api.users.acceptInvite, { token });

  expect(
    await t.run(
      async (ctx) => await resolveMembershipPermissions(ctx, carlaId, vizinhaId),
    ),
  ).toEqual(["dogs.edit"]);
});

test("convite a conta ativa noutra ONG so vale depois do aceite, e sem tocar a senha", async () => {
  const t = convexTest(schema, modules);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read"],
  });

  const { oopaId, vizinhaId, gerenteId } = await t.run(async (ctx) => {
    await ctx.db.insert("authAccounts", {
      userId: carlaId,
      provider: "password",
      providerAccountId: "carla@ong.local",
      secret: "hash-da-senha-da-carla",
    });
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const gerenteId = await ctx.db.insert("users", {
      nome: "Gerente Vizinha",
      name: "Gerente Vizinha",
      email: "gerente@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: gerenteId,
      organization_id: vizinhaId,
      permissions: ["users.invite", "users.manage_permissions"],
    });
    return { oopaId: await ensureTestOrganization(ctx), vizinhaId, gerenteId };
  });

  const estado = () =>
    t.run(async (ctx) => ({
      contas: await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", "carla@ong.local"))
        .collect(),
      credenciais: (
        await ctx.db
          .query("authAccounts")
          .withIndex("providerAndAccountId", (q) =>
            q.eq("provider", "password").eq("providerAccountId", "carla@ong.local"),
          )
          .collect()
      ).map((credencial) => credencial.secret),
      permissoesOopa: await resolveMembershipPermissions(ctx, carlaId, oopaId),
      permissoesVizinha: await resolveMembershipPermissions(ctx, carlaId, vizinhaId),
    }));
  const ongsDaCarla = () =>
    asUser(t, carlaId, async (client) =>
      (await client.query(api.users.myOrganizations, {})).map((ong) => ong.slug),
    );

  await asUser(t, gerenteId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Carla Agente",
      email: "carla@ong.local",
      organizacao: "ONG Vizinha",
      permissions: ["dogs.read", "dogs.edit"],
    });
  });

  // Pendente: a conta e a senha seguem as mesmas, e a ONG Vizinha ainda nao
  // e porta nenhuma — nem no seletor, nem trocando para ela a forca.
  const pendente = await estado();
  expect(pendente.contas).toHaveLength(1);
  expect(pendente.credenciais).toEqual(["hash-da-senha-da-carla"]);
  expect(pendente.permissoesVizinha).toEqual([]);
  expect(pendente.permissoesOopa).toEqual(["dogs.read"]);
  expect(await ongsDaCarla()).not.toContain("ong-vizinha");
  await expect(
    asUser(t, carlaId, (client) =>
      client.mutation(api.users.setActiveOrganization, { organizationId: vizinhaId }),
    ),
  ).rejects.toThrow(/permissão/i);

  // Uma senha que chegue no aceite de quem ja tem conta e ignorada: aceitar
  // um convite nao e caminho para trocar a senha de ninguem.
  await t.action(api.users.acceptInvite, {
    token: tokenDoUltimoConvite("carla@ong.local"),
    password: "senha-que-nao-deve-valer",
  });

  const aceito = await estado();
  expect(aceito.contas).toHaveLength(1);
  expect(aceito.credenciais).toEqual(["hash-da-senha-da-carla"]);
  expect(aceito.permissoesVizinha).toEqual(["dogs.read", "dogs.edit"]);
  expect(aceito.permissoesOopa).toEqual(["dogs.read"]);
  expect(await ongsDaCarla()).toContain("ong-vizinha");
  await asUser(t, carlaId, (client) =>
    client.mutation(api.users.setActiveOrganization, { organizationId: vizinhaId }),
  );
  expect(
    (
      await asUser(t, carlaId, (client) =>
        client.query(api.users.activeOrganization, {}),
      )
    )?.slug,
  ).toBe("ong-vizinha");
});

test("o log de convite aceito cai na ONG do convite, nao na ONG ativa da conta", async () => {
  const t = convexTest(schema, modules);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read"],
  });

  const token = "token-ong-do-convite";
  const vizinhaId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    await insertMembership(ctx, {
      user_id: carlaId,
      organization_id: vizinhaId,
      permissions: ["dogs.edit"],
      aceite: "pendente",
    });
    await ctx.db.insert("user_invites", {
      organization_id: vizinhaId,
      user_id: carlaId,
      email: "carla@ong.local",
      conta_existente: true,
      token_hash: await hashToken(token),
      expires_at: Date.now() + INVITE_TTL_MS,
      criado_em: Date.now(),
      criado_por: carlaId,
    });
    // A ONG escolhida no seletor e a outra: e ela que a resolucao da sessao
    // devolveria, e nao e onde o convite foi aceito.
    await ctx.db.patch(carlaId, {
      active_organization_id: await ensureTestOrganization(ctx),
    });
    return vizinhaId;
  });

  await t.action(api.users.acceptInvite, { token });

  const log = await t.run(async (ctx) => {
    const logs = await ctx.db.query("audit_logs").collect();
    return logs.find((registro) => registro.action === "users.accept_invite") ?? null;
  });

  expect(log?.organization_id).toBe(vizinhaId);
});

test("desativar exige que a conta tenha vinculo com a ONG do ator", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  const forasteiroId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const userId = await ctx.db.insert("users", {
      nome: "Forasteiro",
      name: "Forasteiro",
      email: "forasteiro@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: vizinhaId,
      permissions: ["dogs.read"],
    });
    return userId;
  });

  await asUser(t, adminId, async (client) => {
    await expect(
      client.mutation(api.users.deactivate, { userId: forasteiroId }),
    ).rejects.toThrow(/não encontrad/i);
    await expect(
      client.mutation(api.users.setVeterinario, {
        userId: forasteiroId,
        veterinario: true,
      }),
    ).rejects.toThrow(/não encontrad/i);
  });

  // A conta segue ativa na ONG dela: a acao nao pode vir de fora.
  const forasteiro = await t.run(
    async (ctx) => await ctx.db.get("users", forasteiroId),
  );
  expect(forasteiro?.ativo).toBe(true);
  expect(forasteiro?.veterinario).toBeUndefined();
});

test("reconvite reaproveita o vinculo pendente e reemite o token", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read"],
  });

  const { vizinhaId, gerenteId } = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const gerenteId = await ctx.db.insert("users", {
      nome: "Gerente Vizinha",
      name: "Gerente Vizinha",
      email: "gerente@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: gerenteId,
      organization_id: vizinhaId,
      permissions: ["users.invite", "users.manage_permissions"],
    });
    return { vizinhaId, gerenteId };
  });

  await asUser(t, gerenteId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Carla Agente",
      email: "carla@ong.local",
      organizacao: "ONG Vizinha",
      permissions: ["dogs.read"],
    });
  });

  // O convite expira e a pessoa nunca chegou a aceitar.
  await t.run(async (ctx) => {
    const convite = await ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q.eq("organization_id", vizinhaId).eq("email", "carla@ong.local"),
      )
      .unique();
    await ctx.db.patch(convite!._id, { expires_at: Date.now() - 1 });
  });

  await asUser(t, gerenteId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Carla Agente",
      email: "carla@ong.local",
      organizacao: "ONG Vizinha",
      permissions: ["dogs.read", "dogs.edit"],
    });
  });

  const { vinculos, convites } = await t.run(async (ctx) => ({
    vinculos: await ctx.db
      .query("memberships")
      .withIndex("by_user_and_organization", (q) =>
        q.eq("user_id", carlaId).eq("organization_id", vizinhaId),
      )
      .collect(),
    convites: await ctx.db
      .query("user_invites")
      .withIndex("by_organization_and_email", (q) =>
        q.eq("organization_id", vizinhaId).eq("email", "carla@ong.local"),
      )
      .collect(),
  }));

  // Um vinculo so, com as permissoes do convite mais novo, e um token novo.
  expect(vinculos).toHaveLength(1);
  expect(vinculos[0].permissions).toEqual(["dogs.read", "dogs.edit"]);
  expect(vinculos[0].aceite).toBe("pendente");
  expect(convites).toHaveLength(2);
  expect(convites.some((convite) => convite.expires_at > Date.now())).toBe(true);

  // Quem ja esta na equipe nao recebe convite — e a resposta nao diz isso.
  await asUser(t, adminId, async (client) => {
    await expect(
      client.action(api.users.invite, {
        nome: "Carla Agente",
        email: "carla@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.edit"],
      }),
    ).resolves.toBeNull();
  });

  const vinculoNaOopa = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    return await ctx.db
      .query("memberships")
      .withIndex("by_user_and_organization", (q) =>
        q.eq("user_id", carlaId).eq("organization_id", organizationId),
      )
      .unique();
  });

  expect(vinculoNaOopa?.permissions).toEqual(["dogs.read"]);
});

test("desativar alcanca so o vinculo com a ONG do ator", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read"],
  });

  const vizinhaId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    await insertMembership(ctx, {
      user_id: carlaId,
      organization_id: vizinhaId,
      permissions: ["dogs.read", "dogs.edit"],
    });
    return vizinhaId;
  });

  const ficha = await asUser(t, adminId, async (client) => {
    await client.mutation(api.users.deactivate, { userId: carlaId });
    return await client.query(api.users.get, { userId: carlaId });
  });

  const { conta, vinculoVizinha } = await t.run(async (ctx) => ({
    conta: await ctx.db.get("users", carlaId),
    vinculoVizinha: await ctx.db
      .query("memberships")
      .withIndex("by_user_and_organization", (q) =>
        q.eq("user_id", carlaId).eq("organization_id", vizinhaId),
      )
      .unique(),
  }));

  // A ONG que desativou ve a conta inativa; a ONG Vizinha nao perde nada.
  expect(ficha.ativo).toBe(false);
  expect(conta?.ativo).toBe(true);
  expect(vinculoVizinha?.ativo).toBe(true);
  expect(
    await t.run(
      async (ctx) => await resolveMembershipPermissions(ctx, carlaId, vizinhaId),
    ),
  ).toEqual(["dogs.read", "dogs.edit"]);
});

test("desativar o ultimo vinculo nao derruba a conta", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const brunoId = await seedUser(t, {
    nome: "Bruno",
    email: "bruno@ong.local",
    permissions: ["dogs.read"],
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.users.deactivate, { userId: brunoId });
  });

  const { conta, vinculos } = await t.run(async (ctx) => ({
    conta: await ctx.db.get("users", brunoId),
    vinculos: await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("user_id", brunoId))
      .collect(),
  }));

  // A ONG desativa o vinculo dela; a conta so o administrador da plataforma
  // desativa. Sem vinculo efetivo, a conta entra e nao tem ONG ativa.
  expect(conta?.ativo).toBe(true);
  expect(vinculos.map((vinculo) => vinculo.ativo)).toEqual([false]);
  expect(
    await asUser(t, brunoId, async (client) =>
      client.query(api.users.activeOrganization, {}),
    ),
  ).toBeNull();
});

test("setVeterinario alcanca so quem tem vinculo com a ONG do ator", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const brunoId = await seedUser(t, {
    nome: "Bruno",
    email: "bruno@ong.local",
    permissions: ["dogs.read"],
  });

  const forasteiroId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const userId = await ctx.db.insert("users", {
      nome: "Vet Forasteiro",
      name: "Vet Forasteiro",
      email: "vet@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: vizinhaId,
      permissions: ["dogs.read"],
    });
    return userId;
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.users.setVeterinario, {
      userId: brunoId,
      veterinario: true,
    });

    await expect(
      client.mutation(api.users.setVeterinario, {
        userId: forasteiroId,
        veterinario: true,
      }),
    ).rejects.toThrow(/não encontrad/i);
  });

  const { bruno, forasteiro } = await t.run(async (ctx) => ({
    bruno: await ctx.db.get("users", brunoId),
    forasteiro: await ctx.db.get("users", forasteiroId),
  }));

  expect(bruno?.veterinario).toBe(true);
  expect(forasteiro?.veterinario).toBeUndefined();
});

test("get so devolve a ficha de quem tem vinculo com a ONG do ator", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const brunoId = await seedUser(t, {
    nome: "Bruno",
    email: "bruno@ong.local",
    permissions: ["dogs.read"],
  });

  const forasteiroId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const userId = await ctx.db.insert("users", {
      nome: "Forasteiro",
      name: "Forasteiro",
      email: "forasteiro@vizinha.local",
      organizacao: "ONG Vizinha",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: vizinhaId,
      permissions: ["dogs.read"],
    });
    return userId;
  });

  await asUser(t, adminId, async (client) => {
    const ficha = await client.query(api.users.get, { userId: brunoId });
    expect(ficha.nome).toBe("Bruno");

    await expect(client.query(api.users.get, { userId: forasteiroId })).rejects.toThrow(
      /não encontrad/i,
    );
  });
});

test("listOrganizations so devolve as afiliacoes da propria ONG", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  await seedUser(t, {
    nome: "Bruno",
    email: "bruno@ong.local",
    permissions: ["dogs.read"],
  });

  await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    const userId = await ctx.db.insert("users", {
      nome: "Forasteiro",
      name: "Forasteiro",
      email: "forasteiro@vizinha.local",
      organizacao: "Prefeitura de Pelotas",
      ativo: true,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: vizinhaId,
      permissions: ["dogs.read"],
    });
  });

  const afiliacoes = await asUser(t, adminId, async (client) =>
    client.query(api.users.listOrganizations, {}),
  );

  expect(afiliacoes).toEqual(["ONG OOPA"]);
});

/**
 * Issue #76 / ADR 0002: a redefinicao de senha e evento da conta, e nao cai na
 * trilha de auditoria de ONG nenhuma. Antes ela caia na ONG apontada pelo
 * seletor — por isso a sessao aqui opera na **segunda** ONG, a que nada tem a
 * ver com o convite. Se o registro voltasse, apareceria nela (ou na primeira).
 */
test("redefinir a senha nao grava auditoria em ONG nenhuma, qualquer que seja o seletor", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  // Conta de verdade, com senha: o reset passa pelo Convex Auth.
  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Pessoa do Reset",
      email: "reset-seletor@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
  });
  await t.action(api.users.acceptInvite, {
    token: tokenDoUltimoConvite("reset-seletor@ong.local"),
    password: "senha-antiga",
  });

  const rawToken = "token-de-reset-do-teste-76";
  const { resetId, logsAntes } = await t.run(async (ctx) => {
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "reset-seletor@ong.local"))
      .unique();
    if (!user) {
      throw new Error("conta convidada nao foi criada");
    }

    const segundaId = await insertOrganization(ctx, {
      nome: "Segunda ONG",
      cidade: "Pelotas",
      slug: "segunda-ong-reset",
    });
    await insertMembership(ctx, {
      user_id: user._id,
      organization_id: segundaId,
      permissions: ["dogs.read"],
    });
    // O seletor aponta para a segunda ONG no momento do reset.
    await ctx.db.patch(user._id, { active_organization_id: segundaId });

    const now = Date.now();
    const resetId = await ctx.db.insert("password_reset_tokens", {
      user_id: user._id,
      email: "reset-seletor@ong.local",
      token_hash: await hashToken(rawToken),
      expires_at: now + RESET_TTL_MS,
      criado_em: now,
    });

    // Contagem da trilha inteira, de todas as ONGs, logo antes do reset.
    const logsAntes = (await ctx.db.query("audit_logs").collect()).length;

    return { resetId, logsAntes };
  });

  await t.action(api.users.resetPasswordWithToken, {
    token: rawToken,
    password: "senha-nova-123",
  });

  const { reset, logsDepois } = await t.run(async (ctx) => ({
    reset: await ctx.db.get("password_reset_tokens", resetId),
    logsDepois: (await ctx.db.query("audit_logs").collect()).length,
  }));

  // Controle positivo: o reset rodou de fato — sem isso, "nenhum log" passaria
  // tambem se a action tivesse falhado antes de chegar ao fim.
  expect(reset?.used_at).toBeDefined();
  // A garantia nao depende do nome da acao nem da entidade: o reset nao grava
  // nada em ONG nenhuma, entao a trilha tem o mesmo tamanho antes e depois.
  expect(logsDepois).toBe(logsAntes);
}, 30_000);

/**
 * Issue #25: a preferencia de alerta de resgate e do **vinculo**, nao da
 * conta. Se ela voltasse para `users`, o primeiro `expect` cairia — o patch
 * teria ido para o documento da conta e o vinculo continuaria sem valor.
 */
test("preferencia de alerta e por ONG: desligar numa nao alcanca a outra", async () => {
  const t = convexTest(schema, modules);

  const { userId, primeiraId, segundaId } = await t.run(async (ctx) => {
    const primeiraId = await insertOrganization(ctx, {
      nome: "ONG Primeira",
      cidade: "Alegrete",
      slug: "ong-primeira",
    });
    const segundaId = await insertOrganization(ctx, {
      nome: "ONG Segunda",
      cidade: "Pelotas",
      slug: "ong-segunda",
    });

    const userId = await ctx.db.insert("users", {
      nome: "Pessoa de Duas ONGs",
      name: "Pessoa de Duas ONGs",
      email: "duas-ongs@ong.local",
      organizacao: "ONG Primeira",
      ativo: true,
      criado_em: Date.now(),
    });

    await insertMembership(ctx, {
      user_id: userId,
      organization_id: primeiraId,
      permissions: ["rescues.manage"],
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: segundaId,
      permissions: ["rescues.manage"],
    });

    // A sessao opera na primeira ONG.
    await ctx.db.patch(userId, { active_organization_id: primeiraId });

    return { userId, primeiraId, segundaId };
  });

  await asUser(t, userId, (client) =>
    client.mutation(api.users.updateMyPreferences, {
      receber_alertas_resgate: false,
    }),
  );

  const depoisDeDesligar = await t.run(async (ctx) => ({
    primeira: await getMembership(ctx, userId, primeiraId),
    segunda: await getMembership(ctx, userId, segundaId),
    conta: await ctx.db.get("users", userId),
  }));

  expect(depoisDeDesligar.primeira?.receber_alertas_resgate).toBe(false);
  // A outra continua intocada — ausente significa ligado.
  expect(depoisDeDesligar.segunda?.receber_alertas_resgate).toBeUndefined();

  // E a conta nao guarda mais a preferencia: ela desceu inteira para o vinculo.
  expect(depoisDeDesligar.conta).not.toHaveProperty("receber_alertas_resgate");

  // Agora o caminho inverso: mexer na segunda nao religa a primeira.
  await t.run(async (ctx) => {
    await ctx.db.patch(userId, { active_organization_id: segundaId });
  });

  await asUser(t, userId, (client) =>
    client.mutation(api.users.updateMyPreferences, {
      receber_alertas_resgate: true,
    }),
  );

  const depoisDeReligar = await t.run(async (ctx) => ({
    primeira: await getMembership(ctx, userId, primeiraId),
    segunda: await getMembership(ctx, userId, segundaId),
  }));

  expect(depoisDeReligar.segunda?.receber_alertas_resgate).toBe(true);
  expect(depoisDeReligar.primeira?.receber_alertas_resgate).toBe(false);
});

test("editar permissoes numa ONG nao toca o vinculo da mesma conta noutra", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read", "dogs.edit"],
  });

  const vizinhaId = await t.run(async (ctx) => {
    const vizinhaId = await insertOrganization(ctx, {
      nome: "ONG Vizinha",
      cidade: "Pelotas",
      slug: "ong-vizinha",
    });
    await insertMembership(ctx, {
      user_id: carlaId,
      organization_id: vizinhaId,
      permissions: ["dogs.read", "dogs.edit"],
    });
    return vizinhaId;
  });

  const ficha = await asUser(t, adminId, async (client) => {
    await client.mutation(api.users.updatePermissions, {
      userId: carlaId,
      permissions: ["dogs.read"],
    });
    return await client.query(api.users.get, { userId: carlaId });
  });

  // Revogar aqui vale aqui; a ONG Vizinha segue com o que concedeu.
  expect(ficha.permissions).toEqual(["dogs.read"]);
  expect(
    await t.run(
      async (ctx) => await resolveMembershipPermissions(ctx, carlaId, vizinhaId),
    ),
  ).toEqual(["dogs.read", "dogs.edit"]);
});

test("a ficha de quem saiu da equipe nao mostra o ultimo acesso da conta", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const carlaId = await seedUser(t, {
    nome: "Carla Agente",
    email: "carla@ong.local",
    permissions: ["dogs.read"],
  });

  await asUser(t, adminId, async (client) => {
    await client.mutation(api.users.deactivate, { userId: carlaId });
  });

  // Depois de sair, a conta so entra por outro vinculo: o ultimo acesso dela
  // diria a esta ONG que a pessoa segue atuando noutra.
  await t.run(async (ctx) => {
    await ctx.db.patch(carlaId, { ultimo_acesso_em: Date.now() });
  });

  const { ficha, lista } = await asUser(t, adminId, async (client) => ({
    ficha: await client.query(api.users.get, { userId: carlaId }),
    lista: await client.query(api.users.list, {
      paginationOpts: { numItems: 25, cursor: null },
    }),
  }));

  expect(ficha.ativo).toBe(false);
  expect(ficha).not.toHaveProperty("ultimo_acesso_em");
  expect(lista.page.find((membro) => membro._id === carlaId)).not.toHaveProperty(
    "ultimo_acesso_em",
  );
});

test("conta desativada pela plataforma aceita o convite e continua inativa", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);
  const dianaId = await t.run(async (ctx) => {
    const dianaId = await ctx.db.insert("users", {
      nome: "Diana",
      name: "Diana",
      email: "diana@ong.local",
      organizacao: "Outra afiliação",
      // `users.ativo` e da plataforma: foi ela quem desligou esta conta.
      ativo: false,
      criado_em: Date.now(),
    });
    await ctx.db.insert("authAccounts", {
      userId: dianaId,
      provider: "password",
      providerAccountId: "diana@ong.local",
      secret: "hash-da-senha-da-diana",
    });
    return dianaId;
  });

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Diana",
      email: "diana@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });
  });
  const token = tokenDoUltimoConvite("diana@ong.local");
  await t.action(api.users.acceptInvite, { token });

  const depois = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    return {
      conta: await ctx.db.get("users", dianaId),
      vinculo: await getMembership(ctx, dianaId, organizationId),
    };
  });
  // O vinculo e da ONG e passa a valer; a conta segue como a plataforma deixou.
  expect(depois.vinculo?.aceite).toBe("aceito");
  expect(depois.conta?.ativo).toBe(false);
});

test("aceitar liga a conta que nasceu do convite", async () => {
  const t = convexTest(schema, modules);
  const token = "token-conta-nova";
  const { userId } = await t.run(async (ctx) => {
    const organizationId = await ensureTestOrganization(ctx);
    const userId = await ctx.db.insert("users", {
      nome: "Elisa",
      name: "Elisa",
      email: "elisa@ong.local",
      organizacao: "ONG OOPA",
      ativo: false,
      criado_em: Date.now(),
    });
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: ["dogs.read"],
      aceite: "pendente",
    });
    await ctx.db.insert("user_invites", {
      organization_id: organizationId,
      user_id: userId,
      email: "elisa@ong.local",
      conta_existente: false,
      token_hash: await hashToken(token),
      expires_at: Date.now() + INVITE_TTL_MS,
      criado_em: Date.now(),
      criado_por: userId,
    });
    return { userId };
  });

  // Direto na conclusao, sem passar pelo Convex Auth: e ela, e so ela, que
  // liga a conta nascida do convite.
  await t.mutation(internal.users.completeInviteAcceptance, { token });

  const conta = await t.run(async (ctx) => ctx.db.get("users", userId));
  expect(conta?.ativo).toBe(true);
});

/**
 * Conta com `ativo` falso. O `deactivate` antigo deixava a conta assim **e** o
 * vinculo inativo (derrubava a conta so depois de desativar o ultimo vinculo);
 * o reconvite aceito hoje deixa o vinculo efetivo. As duas tem senha — e a
 * senha que separa a conta derrubada da que ainda espera o proprio convite.
 */
async function insertInactiveAccount(
  ctx: MutationCtx,
  email: string,
  {
    senha,
    vinculo,
  }: {
    senha: boolean;
    vinculo: { ativo: boolean; aceite?: "aceito" | "pendente" } | null;
  },
): Promise<Id<"users">> {
  const organizationId = await ensureTestOrganization(ctx);
  const userId = await ctx.db.insert("users", {
    nome: email,
    name: email,
    email,
    organizacao: "ONG OOPA",
    ativo: false,
    criado_em: Date.now(),
  });
  if (senha) {
    await ctx.db.insert("authAccounts", {
      userId,
      provider: "password",
      providerAccountId: email,
      secret: `hash-da-senha-de-${email}`,
    });
  }
  if (vinculo) {
    await insertMembership(ctx, {
      user_id: userId,
      organization_id: organizationId,
      permissions: ["dogs.read"],
      ativo: vinculo.ativo,
      aceite: vinculo.aceite,
    });
  }
  return userId;
}

test("migracao religa so a conta inativa que ja tem senha", async () => {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => ({
    // O estado exato em que o cascade antigo deixava quem saia da ultima ONG.
    derrubada: await insertInactiveAccount(ctx, "derrubada@ong.local", {
      senha: true,
      vinculo: { ativo: false },
    }),
    // A mesma conta, depois de aceitar um reconvite com o aceite novo.
    reconvidada: await insertInactiveAccount(ctx, "reconvidada@ong.local", {
      senha: true,
      vinculo: { ativo: true },
    }),
    conviteAberto: await insertInactiveAccount(ctx, "convidada@ong.local", {
      senha: false,
      vinculo: { ativo: true, aceite: "pendente" },
    }),
    semSenhaSemVinculo: await insertInactiveAccount(ctx, "sem-senha@ong.local", {
      senha: false,
      vinculo: null,
    }),
  }));

  const primeira = await t.mutation(
    internal.users.reactivateLegacyDeactivatedAccounts,
    {},
  );
  expect(primeira).toEqual({ reativadas: 2, isDone: true });

  const ativoDe = async () =>
    await t.run(async (ctx) => {
      const ativo: Record<string, boolean | undefined> = {};
      for (const [nome, id] of Object.entries(ids)) {
        ativo[nome] = (await ctx.db.get("users", id))?.ativo;
      }
      return ativo;
    });
  const depoisDaPrimeira = await ativoDe();
  expect(depoisDaPrimeira).toEqual({
    derrubada: true,
    reconvidada: true,
    conviteAberto: false,
    semSenhaSemVinculo: false,
  });

  // Idempotente: a segunda rodada nao acha ninguem e nao muda nada.
  const segunda = await t.mutation(
    internal.users.reactivateLegacyDeactivatedAccounts,
    {},
  );
  expect(segunda).toEqual({ reativadas: 0, isDone: true });
  expect(await ativoDe()).toEqual(depoisDaPrimeira);
});

test("migracao segue nos lotes agendados ate o fim do indice", async () => {
  vi.useFakeTimers();
  try {
    const t = convexTest(schema, modules);
    // Um lote inteiro de convites em aberto na frente: a unica a religar so
    // aparece no segundo lote, que roda agendado.
    const ultima = await t.run(async (ctx) => {
      for (let i = 0; i < 100; i += 1) {
        await insertInactiveAccount(ctx, `convidada-${i}@ong.local`, {
          senha: false,
          vinculo: { ativo: true, aceite: "pendente" },
        });
      }
      return await insertInactiveAccount(ctx, "ultima@ong.local", {
        senha: true,
        vinculo: { ativo: false },
      });
    });

    const primeiroLote = await t.mutation(
      internal.users.reactivateLegacyDeactivatedAccounts,
      {},
    );
    expect(primeiroLote).toEqual({ reativadas: 0, isDone: false });

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const conta = await t.run(async (ctx) => ctx.db.get("users", ultima));
    expect(conta?.ativo).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
