/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: () => Promise.resolve({ data: { id: "test-email-id" }, error: null }),
    };
  },
}));

import { api, internal } from "./_generated/api";
import { hashToken, INVITE_TTL_MS, RESET_TTL_MS } from "./lib/tokens";
import { insertMembership, resolveMembershipPermissions } from "./lib/memberships";
import { insertOrganization } from "./lib/organizations";
import schema from "./schema";
import {
  asUser,
  ensureTestOrganization,
  seedAdmin,
  seedOrganization,
  seedUser,
} from "./testHelpers";

const modules = import.meta.glob("./**/*.ts");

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

test("convite rejeita email duplicado", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedAdmin(t);

  await asUser(t, adminId, async (client) => {
    await client.action(api.users.invite, {
      nome: "Primeiro",
      email: "dup@ong.local",
      organizacao: "ONG OOPA",
      permissions: ["dogs.read"],
    });

    await expect(
      client.action(api.users.invite, {
        nome: "Segundo",
        email: "dup@ong.local",
        organizacao: "ONG OOPA",
        permissions: ["dogs.read"],
      }),
    ).rejects.toThrow(/email/i);
  });
});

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
    t.mutation(internal.users.consumeInviteToken, { token }),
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
    t.mutation(internal.users.consumeInviteToken, { token: usedToken }),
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

  // A conta segue ativa na ONG dela: desativar e global e nao pode vir de fora.
  const forasteiro = await t.run(
    async (ctx) => await ctx.db.get("users", forasteiroId),
  );
  expect(forasteiro?.ativo).toBe(true);
  expect(forasteiro?.veterinario).toBeUndefined();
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
