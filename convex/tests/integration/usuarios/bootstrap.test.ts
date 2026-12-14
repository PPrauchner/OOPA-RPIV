import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { internal } from "../../../_generated/api";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

describe("bootstrap do administrador da plataforma", () => {
  it("cria o administrador da plataforma sem nenhum vínculo em memberships", async () => {
    const t = convexTest(schema, modules);
    const email = "platform-admin@sistema.local";
    const password = "supersecretpassword123";

    const result = await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email,
      password,
    });

    expect(result).toEqual({
      created: true,
      email,
    });

    // Verifica que o usuário foi criado no banco
    const userId = await t.query(internal.bootstrap.getUserByEmail, { email });
    expect(userId).not.toBeNull();

    await t.run(async (ctx) => {
      const user = await ctx.db.get("users", userId!);
      expect(user).not.toBeNull();
      expect(user?.email).toBe(email);
      expect(user?.platform_admin).toBe(true);
      expect(user?.ativo).toBe(true);

      // Critério central da Issue #30: SEM NENHUM VÍNCULO na tabela memberships
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_user", (q) => q.eq("user_id", userId!))
        .collect();
      expect(memberships).toHaveLength(0);
    });
  });

  it("é estritamente idempotente ao rodar múltiplas vezes", async () => {
    const t = convexTest(schema, modules);
    const email = "admin@plataforma.local";
    const password = "securepassword123";

    // Primeira execução: cria a conta
    const firstRun = await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email,
      password,
    });
    expect(firstRun.created).toBe(true);

    // Segunda execução: reconhece que já existe e é idempotente
    const secondRun = await t.action(internal.bootstrap.ensurePlatformAdmin, {
      email,
      password,
    });
    expect(secondRun).toEqual({
      created: false,
      email,
    });

    await t.run(async (ctx) => {
      // Não duplica usuários
      const allUsersWithEmail = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .collect();
      expect(allUsersWithEmail).toHaveLength(1);

      const user = allUsersWithEmail[0];
      expect(user.platform_admin).toBe(true);
      expect(user.ativo).toBe(true);

      // Permanece sem nenhum vínculo em memberships
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_user", (q) => q.eq("user_id", user._id))
        .collect();
      expect(memberships).toHaveLength(0);
    });
  });

  it("exige senha com pelo menos 8 caracteres", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.action(internal.bootstrap.ensurePlatformAdmin, {
        email: "test@plataforma.local",
        password: "short",
      }),
    ).rejects.toThrow(/min\. 8 caracteres/i);
  });
});
