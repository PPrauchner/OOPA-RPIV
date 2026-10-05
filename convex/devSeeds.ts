import { v } from "convex/values";

import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
// Seed de desenvolvimento: cria organização e bairros para teste manual no navegador sem login prévio
// eslint-disable-next-line no-restricted-imports -- seed de dev, roda antes de existir conta ou vínculo
import { mutation } from "./_generated/server";

export const seedDev = mutation({
  args: {},
  returns: v.object({
    organizationId: v.id("organizations"),
    slug: v.string(),
  }),
  handler: async (ctx) => {
    const existing = await findOrganizationBySlug(ctx, "opaa");
    const orgId = existing
      ? existing._id
      : await insertOrganization(ctx, {
          nome: "OPAA Pelotas",
          cidade: "Pelotas",
          slug: "opaa",
        });

    const bairrosSeed = ["Centro", "Fragata", "Três Vendas", "Areal", "Laranjal"];
    for (const nome of bairrosSeed) {
      const existingBairro = await ctx.db
        .query("bairros")
        .withIndex("by_organization_and_nome", (q) =>
          q.eq("organization_id", orgId).eq("nome", nome),
        )
        .unique();
      if (!existingBairro) {
        await ctx.db.insert("bairros", {
          organization_id: orgId,
          nome,
          ativo: true,
          criado_em: Date.now(),
        });
      }
    }

    return {
      organizationId: orgId,
      slug: "opaa",
    };
  },
});
