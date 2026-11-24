import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";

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

function tokenDoUltimoConvite(email: string): string {
  const enviado = [...emailsEnviados].reverse().find((item) => item.to === email);
  const token = enviado?.html.match(/\/accept-invite\/([^"]+)/)?.[1];
  if (!token) {
    throw new Error(`Nenhum convite enviado para ${email}`);
  }
  return token;
}

import { api } from "../../../_generated/api";
import { asUser, seedAdmin, seedPlatformAdmin } from "../../support/testHelpers";
import schema from "../../../schema";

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

beforeEach(() => {
  emailsEnviados.length = 0;
});

test("administrador da plataforma convida o primeiro coordenador com sucesso", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "ONG Esperança Animal",
      cidade: "Porto Alegre",
      slug: "esperanca-animal",
    });
  });

  let orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });
  expect(orgs[0].coordenador?.status).toBe("nenhum");

  // 3. Convida o primeiro coordenador
  await asUser(t, platformAdminId, async (client) => {
    await client.action(api.platform.inviteFirstCoordinator, {
      organizationId,
      nome: "Primeiro Coordenador",
      email: "coord@esperanca.org",
      telefone: "51999998888",
    });
  });

  // 4. Confirma que o e-mail transacional foi disparado com o token
  expect(emailsEnviados.length).toBe(1);
  expect(emailsEnviados[0].to).toBe("coord@esperanca.org");
  const token = tokenDoUltimoConvite("coord@esperanca.org");
  expect(token).toBeDefined();

  // 5. Confirma que a query listOrganizations reflete o status "pendente"
  orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });
  expect(orgs[0].coordenador?.status).toBe("pendente");
  expect(orgs[0].coordenador?.email).toBe("coord@esperanca.org");
  expect(orgs[0].coordenador?.nome).toBe("Primeiro Coordenador");

  const user = await t.run(async (ctx) => {
    return await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "coord@esperanca.org"))
      .unique();
  });
  expect(user?.ativo).toBe(false);
  expect(user?.nome).toBe("Primeiro Coordenador");

  const membership = await t.run(async (ctx) => {
    return await ctx.db
      .query("memberships")
      .withIndex("by_user_and_organization", (q) =>
        q.eq("user_id", user!._id).eq("organization_id", organizationId),
      )
      .unique();
  });
  expect(membership?.permissions).toContain("users.invite");
  expect(membership?.permissions).toContain("dogs.read");
  expect(membership?.permissions).toContain("dogs.edit");

  await t.action(api.users.acceptInvite, {
    token,
    password: "senhaSegura123!",
  });

  // 8. Após aceite, a conta fica ativa e o status na listagem vira "ativo"
  orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });
  expect(orgs[0].coordenador?.status).toBe("ativo");
  expect(orgs[0].coordenador?.nome).toBe("Primeiro Coordenador");
  expect(orgs[0].coordenador?.email).toBe("coord@esperanca.org");
});

test("impede convite de primeiro coordenador quando a ONG já tem coordenador ativo", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "ONG Amigo Fiel",
      cidade: "Bagé",
      slug: "amigo-fiel",
    });
  });

  // Convida primeiro coordenador
  await asUser(t, platformAdminId, async (client) => {
    await client.action(api.platform.inviteFirstCoordinator, {
      organizationId,
      nome: "Coordenadora Maria",
      email: "maria@amigofiel.org",
    });
  });

  const token = tokenDoUltimoConvite("maria@amigofiel.org");

  // Maria aceita o convite
  await t.action(api.users.acceptInvite, {
    token,
    password: "senhaForte1234",
  });

  // Tentativa de convidar novo primeiro coordenador é barrada
  await expect(
    asUser(t, platformAdminId, async (client) => {
      await client.action(api.platform.inviteFirstCoordinator, {
        organizationId,
        nome: "Outro Coordenador",
        email: "outro@amigofiel.org",
      });
    }),
  ).rejects.toThrow(/já possui um coordenador ativo/i);
});

test("reenvio de convite atualiza token e dispara novo e-mail", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "ONG Resgate Animal",
      cidade: "Pelotas",
      slug: "resgate-animal",
    });
  });

  // Convite inicial
  await asUser(t, platformAdminId, async (client) => {
    await client.action(api.platform.inviteFirstCoordinator, {
      organizationId,
      nome: "Carlos Silva",
      email: "carlos@resgate.org",
    });
  });

  const token1 = tokenDoUltimoConvite("carlos@resgate.org");
  expect(emailsEnviados.length).toBe(1);

  // Reenvio de convite
  await asUser(t, platformAdminId, async (client) => {
    await client.action(api.platform.resendFirstCoordinatorInvite, {
      organizationId,
    });
  });

  expect(emailsEnviados.length).toBe(2);
  const token2 = tokenDoUltimoConvite("carlos@resgate.org");
  expect(token2).not.toBe(token1);

  // O token antigo foi invalidado e o novo funciona
  const previewAntigo = await t.query(api.users.getInvitePreview, { token: token1 });
  expect(previewAntigo.status).toBe("invalid");

  const previewNovo = await t.query(api.users.getInvitePreview, { token: token2 });
  expect(previewNovo.status).toBe("valid");

  // Aceita com o novo token
  await t.action(api.users.acceptInvite, {
    token: token2,
    password: "novaSenhaSegura123!",
  });

  // Listagem reflete coordenador ativo
  const orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });
  expect(orgs[0].coordenador?.status).toBe("ativo");
});

test("convidar pessoa que já tem conta na plataforma cria vínculo pendente sem pedir senha nova", async () => {
  const t = convexTest(schema, modules);
  const platformAdminId = await seedPlatformAdmin(t);

  // Cria um coordenador ativo na primeira ONG
  const ong1AdminId = await seedAdmin(t);
  const usuarioExistente = await t.run(async (ctx) => {
    return await ctx.db.get("users", ong1AdminId);
  });
  expect(usuarioExistente?.email).toBeDefined();

  // Cria segunda organização
  const { organizationId: org2Id } = await asUser(
    t,
    platformAdminId,
    async (client) => {
      return await client.mutation(api.platform.createOrganization, {
        nome: "Segunda ONG",
        cidade: "Santa Maria",
        slug: "segunda-ong",
      });
    },
  );

  // Convidar o usuário existente para ser o primeiro coordenador da segunda ONG
  await asUser(t, platformAdminId, async (client) => {
    await client.action(api.platform.inviteFirstCoordinator, {
      organizationId: org2Id,
      nome: usuarioExistente!.nome,
      email: usuarioExistente!.email!,
    });
  });

  const token = tokenDoUltimoConvite(usuarioExistente!.email!);

  // Preview indica que a conta já existe
  const preview = await t.query(api.users.getInvitePreview, { token });
  expect(preview).toMatchObject({
    status: "valid",
    conta_existente: true,
  });

  // Aceita sem precisar de nova senha
  await t.action(api.users.acceptInvite, { token });

  // A segunda ONG agora tem coordenador ativo
  const orgs = await asUser(t, platformAdminId, async (client) => {
    return await client.query(api.platform.listOrganizations, {});
  });
  const org2 = orgs.find((o) => o._id === org2Id);
  expect(org2?.coordenador?.status).toBe("ativo");
});

test("usuário comum da ONG não consegue convidar nem reenviar primeiro coordenador", async () => {
  const t = convexTest(schema, modules);
  const ongAdminId = await seedAdmin(t);
  const platformAdminId = await seedPlatformAdmin(t);

  const { organizationId } = await asUser(t, platformAdminId, async (client) => {
    return await client.mutation(api.platform.createOrganization, {
      nome: "ONG Protetora",
      cidade: "Caxias",
      slug: "ong-protetora",
    });
  });

  await expect(
    asUser(t, ongAdminId, async (client) => {
      await client.action(api.platform.inviteFirstCoordinator, {
        organizationId,
        nome: "Invasor",
        email: "invasor@teste.org",
      });
    }),
  ).rejects.toThrow(/administradores da plataforma/i);

  await expect(
    asUser(t, ongAdminId, async (client) => {
      await client.action(api.platform.resendFirstCoordinatorInvite, {
        organizationId,
      });
    }),
  ).rejects.toThrow(/administradores da plataforma/i);
});
