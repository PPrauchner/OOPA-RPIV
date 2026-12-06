import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import schema from "../../schema";
import { seedTwoOrganizations } from "../support/testHelpers";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

type Target = Id<"permission_templates">;
const input = {
  nome: "Voluntário",
  descricao: "Leitura de animais",
  permissions: ["dogs.read" as const],
};

test("modelos respeitam as quatro formas do contrato de isolamento", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const own = t.withIdentity({ subject: a.adminId });
  const other = t.withIdentity({ subject: b.adminId });
  // O mesmo nome é permitido nas duas ONGs, sem revelar o modelo alheio.
  const ownId = await own.mutation(api.permissionTemplates.create, input);
  const otherId = await other.mutation(api.permissionTemplates.create, input);
  const missingId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("permission_templates", {
      ...input,
      organization_id: a.organizationId,
      ativo: true,
      criado_em: Date.now(),
    });
    await ctx.db.delete(id);
    return id;
  });
  const probes: Probe<Target>[] = [
    ...["list", "listForInvite"].map(
      (name): Probe<Target> => ({
        name: `permissionTemplates.${name}`,
        form: "does-not-list",
        call: (client) =>
          name === "list"
            ? client.query(api.permissionTemplates.list, {})
            : client.query(api.permissionTemplates.listForInvite, {}),
        resultIds: (result) => (result as { _id: string }[]).map((row) => row._id),
        count: (result) => (result as unknown[]).length,
      }),
    ),
    {
      name: "permissionTemplates.get",
      form: "does-not-open",
      call: (client, templateId) =>
        client.query(api.permissionTemplates.get, { templateId }),
    },
    {
      name: "permissionTemplates.update",
      form: "does-not-alter",
      call: (client, templateId) =>
        client.mutation(api.permissionTemplates.update, {
          ...input,
          templateId,
          nome: "Editado",
          permissions: ["people.read"],
        }),
    },
    {
      name: "permissionTemplates.duplicate",
      form: "does-not-alter",
      call: (client, templateId) =>
        client.mutation(api.permissionTemplates.duplicate, { templateId }),
    },
    {
      name: "permissionTemplates.setActive",
      form: "does-not-alter",
      call: (client, templateId) =>
        client.mutation(api.permissionTemplates.setActive, {
          templateId,
          ativo: false,
        }),
    },
  ];
  await assertIsolationContract(t, {
    domain: "permissionTemplates",
    actor: a.adminId,
    ownTarget: ownId,
    otherOrgTarget: otherId,
    missingTarget: missingId,
    targetId: (id) => id,
    probes,
    targetState: () => other.query(api.permissionTemplates.list, {}),
  });
  // Confirma que as escritas de controle realmente funcionaram.
  expect(
    await own.query(api.permissionTemplates.get, { templateId: ownId }),
  ).toMatchObject({
    nome: "Editado",
    permissions: ["people.read"],
    ativo: false,
  });
  expect(await own.query(api.permissionTemplates.list, {})).toHaveLength(2);
  expect(
    await other.query(api.permissionTemplates.get, { templateId: otherId }),
  ).toMatchObject(input);
});

test("editar ou desativar modelo preserva permissões já aplicadas ao vínculo", async () => {
  const t = convexTest(schema, modules);
  const { a, b } = await seedTwoOrganizations(t);
  const admin = t.withIdentity({ subject: a.adminId });
  const templateId = await admin.mutation(api.permissionTemplates.create, input);
  const template = await admin.query(api.permissionTemplates.get, { templateId });
  await admin.mutation(api.users.updatePermissions, {
    userId: a.volunteerId,
    permissions: template.permissions,
  });
  const member = t.withIdentity({ subject: a.volunteerId });
  const otherMember = t.withIdentity({ subject: b.volunteerId });
  const before = await member.query(api.users.me, {});
  const otherBefore = await otherMember.query(api.users.me, {});
  expect(before?.permissions).toEqual(["dogs.read"]);
  await admin.mutation(api.permissionTemplates.update, {
    ...input,
    templateId,
    permissions: ["people.read"],
  });
  await admin.mutation(api.permissionTemplates.setActive, { templateId, ativo: false });
  expect((await member.query(api.users.me, {}))?.permissions).toEqual(
    before?.permissions,
  );
  expect((await otherMember.query(api.users.me, {}))?.permissions).toEqual(
    otherBefore?.permissions,
  );
  expect(await admin.query(api.permissionTemplates.listForInvite, {})).toEqual([]);
});
