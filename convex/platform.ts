import { v } from "convex/values";

// Console da plataforma (ADR 0001): administradores da plataforma nao possuem
// vinculo com nenhuma ONG e operam fora do isolamento de tenant.
// eslint-disable-next-line no-restricted-imports -- console da plataforma, sem vínculo de ONG; cada função exige requirePlatformAdmin
import { mutation, query } from "./_generated/server";
import { isValidEmail, organizationStatusValidator } from "./domainValidators";
import { notFound, validationError } from "./errors";
import { requirePlatformAdmin } from "./lib/auth";
import { insertOrganization, patchOrganization } from "./lib/organizations";
import { provisionNewOrganization } from "./seeds";

const platformOrganizationValidator = v.object({
  _id: v.id("organizations"),
  _creationTime: v.number(),
  nome: v.string(),
  slug: v.string(),
  cidade: v.string(),
  cnpj: v.optional(v.string()),
  email: v.optional(v.string()),
  telefone: v.optional(v.string()),
  situacao: organizationStatusValidator,
  criado_em: v.number(),
});

/**
 * Listagem de todas as organizacoes cadastradas para o console da plataforma.
 * Exclusivo para platform_admin (ADR 0001 / D03).
 */
export const listOrganizations = query({
  args: {},
  returns: v.array(platformOrganizationValidator),
  handler: async (ctx) => {
    await requirePlatformAdmin(ctx);

    const orgs = await ctx.db.query("organizations").collect();
    return orgs
      .sort((a, b) => b.criado_em - a.criado_em)
      .map((org) => ({
        _id: org._id,
        _creationTime: org._creationTime,
        nome: org.nome,
        slug: org.slug,
        cidade: org.cidade,
        cnpj: org.cnpj,
        email: org.email,
        telefone: org.telefone,
        situacao: org.situacao,
        criado_em: org.criado_em,
      }));
  },
});

/**
 * Cadastro de uma nova organizacao no console da plataforma.
 * Exclusivo para platform_admin (ADR 0001 / D03).
 * O slug e unico e imutavel. O CNPJ (quando informado) tambem e unico.
 */
export const createOrganization = mutation({
  args: {
    nome: v.string(),
    cidade: v.string(),
    slug: v.string(),
    cnpj: v.optional(v.string()),
    email: v.optional(v.string()),
    telefone: v.optional(v.string()),
  },
  returns: v.object({
    organizationId: v.id("organizations"),
    slug: v.string(),
  }),
  handler: async (ctx, args) => {
    const actor = await requirePlatformAdmin(ctx);

    const nome = args.nome.trim();
    if (nome.length < 2) {
      throw validationError("Nome da organização deve ter no mínimo 2 caracteres.");
    }

    const cidade = args.cidade.trim();
    if (!cidade) {
      throw validationError("Cidade é obrigatória.");
    }

    if (args.email && args.email.trim() !== "") {
      const email = args.email.trim().toLowerCase();
      if (!isValidEmail(email)) {
        throw validationError("Email de contato inválido.");
      }
    }

    const organizationId = await insertOrganization(ctx, {
      nome,
      cidade,
      slug: args.slug,
      cnpj: args.cnpj,
      email: args.email?.trim() || undefined,
      telefone: args.telefone?.trim() || undefined,
      criado_por: actor._id,
    });

    // Provisionamento automático de catálogos padrão (RF37 / Issue #27)
    await provisionNewOrganization(ctx, organizationId);

    const created = await ctx.db.get("organizations", organizationId);
    if (!created) {
      throw validationError("Falha ao cadastrar organização.");
    }

    return {
      organizationId,
      slug: created.slug,
    };
  },
});

/**
 * Suspende uma ONG ativa. A ONG continua existindo com todos os dados
 * preservados, mas nenhum membro consegue abrir sessao de trabalho enquanto
 * durar a suspensao (issue #29).
 * Exclusivo para platform_admin (ADR 0001 / D03).
 */
export const suspendOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePlatformAdmin(ctx);

    const org = await ctx.db.get("organizations", args.organizationId);
    if (!org) {
      throw notFound("Organização");
    }
    if (org.situacao === "suspensa") {
      throw validationError("A organização já está suspensa.");
    }

    await patchOrganization(ctx, args.organizationId, { situacao: "suspensa" });
    return null;
  },
});

/**
 * Reativa uma ONG suspensa, permitindo que os membros voltem a operar
 * normalmente (issue #29).
 * Exclusivo para platform_admin (ADR 0001 / D03).
 */
export const reactivateOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePlatformAdmin(ctx);

    const org = await ctx.db.get("organizations", args.organizationId);
    if (!org) {
      throw notFound("Organização");
    }
    if (org.situacao === "ativa") {
      throw validationError("A organização já está ativa.");
    }

    await patchOrganization(ctx, args.organizationId, { situacao: "ativa" });
    return null;
  },
});
