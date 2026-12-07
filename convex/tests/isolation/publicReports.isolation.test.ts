import { defineTestModules } from "../support/testModules";

import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { assertIsolationContract, type Probe } from "../../isolationContract";
import {
  asUser,
  SECOND_TEST_ORGANIZATION_SLUG,
  seedTwoOrganizations,
} from "../support/testHelpers";
import schema from "../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../**/*.ts", "!../../tests/**/*.test.ts"]),
);

type ReportTarget = {
  reportId: Id<"public_reports">;
  archivableReportId: Id<"public_reports">;
};

test("publicReports respeita o contrato de isolamento entre ONGs", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();

  const { a, b } = await seedTwoOrganizations(t, async (ctx, organizationId) => {
    const reportId = await ctx.db.insert("public_reports", {
      organization_id: organizationId,
      tipo_denuncia: "maus_tratos",
      descricao: "Denúncia existente 1",
      status: "novo",
      fotos: [],
      criado_em: now,
    });
    const archivableReportId = await ctx.db.insert("public_reports", {
      organization_id: organizationId,
      tipo_denuncia: "outro",
      descricao: "Denúncia existente 2",
      status: "novo",
      fotos: [],
      criado_em: now,
    });
    return { reportId, archivableReportId };
  });

  await asUser(t, a.adminId, async (client) => {
    await client.mutation(api.seeds.seedAll, {});
  });
  await asUser(t, b.adminId, async (client) => {
    await client.mutation(api.seeds.seedAll, {});
  });

  const missingReportId = await t.run(async (ctx) => {
    const tempId = await ctx.db.insert("public_reports", {
      organization_id: a.organizationId,
      tipo_denuncia: "maus_tratos",
      descricao: "Temporária",
      status: "novo",
      fotos: [],
      criado_em: now,
    });
    await ctx.db.delete(tempId);
    return tempId;
  });

  const probes: Probe<ReportTarget>[] = [
    {
      name: "publicReports.list",
      form: "does-not-list",
      call: (client) =>
        client.query(api.publicReports.list, {
          paginationOpts: { numItems: 50, cursor: null },
        }),
      resultIds: (result) =>
        (result as { page: { _id: string }[] }).page.map((report) => report._id),
    },
    {
      name: "publicReports.convertToOccurrence",
      form: "does-not-open",
      call: (client, target) =>
        client.mutation(api.publicReports.convertToOccurrence, {
          publicReportId: target.reportId,
        }),
    },
    {
      name: "publicReports.archive",
      form: "does-not-alter",
      call: (client, target) =>
        client.mutation(api.publicReports.archive, {
          publicReportId: target.archivableReportId,
        }),
    },
  ];

  await assertIsolationContract<ReportTarget>(t, {
    domain: "publicReports",
    actor: a.adminId,
    ownTarget: a.extra,
    otherOrgTarget: b.extra,
    missingTarget: { reportId: missingReportId, archivableReportId: missingReportId },
    targetId: (target) => target.reportId,
    probes,
    targetState: () =>
      t.run(async (ctx) => {
        const r1 = await ctx.db.get("public_reports", b.extra.reportId);
        const r2 = await ctx.db.get("public_reports", b.extra.archivableReportId);
        return { r1: r1?.status, r2: r2?.status };
      }),
  });

  // Cobertura da criação pública de denúncia sob isolamento:
  // A denúncia nasce na ONG do slug passado pela URL, sem autenticação.
  const reportCriadoB = await t.mutation(api.publicReports.create, {
    slug: SECOND_TEST_ORGANIZATION_SLUG,
    tipo_denuncia: "abandono",
    descricao: "Cão abandonado na ONG B",
    photo_storage_ids: [],
  });

  const reportSalvoB = await t.run(async (ctx) =>
    ctx.db.get("public_reports", reportCriadoB),
  );
  expect(reportSalvoB?.organization_id).toBe(b.organizationId);

  // A ONG A não lista essa denúncia
  const listagemA = await asUser(t, a.adminId, async (client) =>
    client.query(api.publicReports.list, {
      paginationOpts: { numItems: 50, cursor: null },
    }),
  );
  expect(listagemA.page.find((r) => r._id === reportCriadoB)).toBeUndefined();

  // A ONG B lista essa denúncia
  const listagemB = await asUser(t, b.adminId, async (client) =>
    client.query(api.publicReports.list, {
      paginationOpts: { numItems: 50, cursor: null },
    }),
  );
  expect(listagemB.page.find((r) => r._id === reportCriadoB)).toBeDefined();
});
