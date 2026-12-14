/**
 * O seed de desenvolvimento (issue #19): o ambiente de `dev` nasce com **duas
 * ONGs povoadas** — equipe, animais, pessoas e ocorrências próprios, e
 * catálogos próprios (bairros, tipos de ocorrência, modelos de permissão) — e
 * com uma conta com vínculo nas duas, o parceiro externo, com permissões
 * diferentes em cada.
 *
 * O risco desta etapa não é "não funciona", é "funciona e vaza". Com duas ONGs
 * desde o primeiro `dev`, um vazamento aparece no primeiro teste manual. Por
 * isso os nomes não se repetem entre as ONGs (cães, pessoas, o tipo de
 * ocorrência e o modelo de permissão próprios de cada uma): qualquer nome da
 * outra ONG na tela é vazamento à vista.
 *
 * Não é o seed do Playwright (`e2eSeed.ts`): aquele apaga e recria um recorte
 * estreito a cada execução; este só **acrescenta** o que falta e pode rodar de
 * novo sem duplicar nada nem desfazer o que alguém criou à mão.
 *
 * Tudo aqui é `internal*`: só `npx convex run devSeeds:seed` (com credencial
 * de admin do deployment) alcança. A senha das contas vem de quem chama, ou de
 * `BOOTSTRAP_ADMIN_PASSWORD` no ambiente do deployment — nenhuma credencial no
 * repositório.
 */
import { createAccount } from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { DataModel, Id } from "./_generated/dataModel";
// Builder interno (ADR 0001): o seed cria as ONGs e as contas que as operam —
// roda antes de existir qualquer vínculo, fora de qualquer sessão de ONG.
/* eslint-disable no-restricted-imports -- ver comentário acima */
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "./_generated/server";
/* eslint-enable no-restricted-imports */
import {
  getMembership,
  insertMembership,
  setMembershipPermissions,
} from "./lib/memberships";
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import {
  moduleMapToPermissions,
  type Permission,
  SEED_PERMISSION_TEMPLATES,
} from "./permissions";
import { provisionNewOrganization } from "./seeds";

type DevAccount = { email: string; nome: string; organizacao: string };

export const DEV_PARTNER: DevAccount = {
  email: "parceiro@dev.local",
  nome: "Paulo Parceiro",
  organizacao: "Clínica Parceira",
};

/**
 * As duas ONGs. A primeira é a ONG ativa do parceiro ao entrar: a resolução
 * sem escolha cai no vínculo mais antigo.
 */
export const DEV_ORGANIZATIONS = [
  {
    slug: "opaa-alegrete",
    nome: "OPAA Alegrete",
    cidade: "Alegrete",
    admin: { email: "admin@opaa.dev.local", nome: "Ana Alegrete" },
    voluntario: { email: "voluntario@opaa.dev.local", nome: "Vitor Voluntário" },
    partnerTemplate: "Pet Shop Parceiro",
    bairros: ["Centro", "Cidade Alta", "Ibirapuitã", "Promorar", "Zona Rural"],
    occurrenceType: {
      nome: "Feira de Adoção Alegrete",
      categoria: "adocao",
      requer_foto: false,
      gravidade_padrao: "info",
    },
    permissionTemplate: {
      nome: "Lar Temporário Alegrete",
      descricao: "Acolhe cães em casa e registra a rotina deles.",
      base: "Voluntario de Campo",
    },
    dogs: [
      { nome: "Caramelo", sexo: "macho", porte: "medio", status_atual: "na_ong" },
      { nome: "Pitanga", sexo: "femea", porte: "pequeno", status_atual: "na_ong" },
      { nome: "Tobias", sexo: "macho", porte: "grande", status_atual: "comunitario" },
    ],
    people: [
      { nome_completo: "Joana Tutora Alegrete", telefone: "55999990001" },
      { nome_completo: "Marcos Denunciante Alegrete", telefone: "55999990002" },
    ],
  },
  {
    slug: "patas-pelotas",
    nome: "Patas Pelotas",
    cidade: "Pelotas",
    admin: { email: "admin@patas.dev.local", nome: "Bruna Pelotas" },
    voluntario: { email: "voluntario@patas.dev.local", nome: "Lia Voluntária" },
    partnerTemplate: "Leitura Restrita",
    bairros: ["Centro", "Fragata", "Três Vendas", "Areal", "Laranjal"],
    occurrenceType: {
      nome: "Mutirão de Castração Pelotas",
      categoria: "clinica",
      requer_foto: false,
      gravidade_padrao: "baixa",
    },
    permissionTemplate: {
      nome: "Motorista de Resgate Pelotas",
      descricao: "Leva e busca os cães nos resgates e consultas.",
      base: "Voluntario de Campo",
    },
    dogs: [
      { nome: "Paçoca", sexo: "femea", porte: "medio", status_atual: "na_ong" },
      { nome: "Bidu", sexo: "macho", porte: "pequeno", status_atual: "na_ong" },
      { nome: "Nina", sexo: "femea", porte: "grande", status_atual: "desaparecido" },
    ],
    people: [
      { nome_completo: "Rafael Tutor Pelotas", telefone: "53999990001" },
      { nome_completo: "Sônia Denunciante Pelotas", telefone: "53999990002" },
    ],
  },
] as const;

type DevOrganization = (typeof DEV_ORGANIZATIONS)[number];

function templatePermissions(nome: string): Permission[] {
  const template = SEED_PERMISSION_TEMPLATES.find((item) => item.nome === nome);
  if (!template) {
    throw new Error(`Modelo de permissão inexistente: ${nome}`);
  }
  return moduleMapToPermissions(template.moduleMap);
}

function staffAccounts(seed: DevOrganization): DevAccount[] {
  return [
    { ...seed.admin, organizacao: seed.nome },
    { ...seed.voluntario, organizacao: seed.nome },
  ];
}

async function ensureOrganization(
  ctx: MutationCtx,
  seed: DevOrganization,
): Promise<Id<"organizations">> {
  const existing = await findOrganizationBySlug(ctx, seed.slug);
  const organizationId =
    existing?._id ??
    (await insertOrganization(ctx, {
      slug: seed.slug,
      nome: seed.nome,
      cidade: seed.cidade,
    }));
  await provisionNewOrganization(ctx, organizationId);
  return organizationId;
}

async function ensureUser(ctx: MutationCtx, account: DevAccount): Promise<Id<"users">> {
  const existing = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", account.email))
    .unique();
  if (existing) {
    return existing._id;
  }
  return await ctx.db.insert("users", {
    nome: account.nome,
    name: account.nome,
    email: account.email,
    organizacao: account.organizacao,
    ativo: true,
    criado_em: Date.now(),
  });
}

async function ensureMembership(
  ctx: MutationCtx,
  userId: Id<"users">,
  organizationId: Id<"organizations">,
  permissions: readonly Permission[],
) {
  const membership = await getMembership(ctx, userId, organizationId);
  if (membership) {
    await setMembershipPermissions(ctx, membership._id, permissions);
    return;
  }
  await insertMembership(ctx, {
    user_id: userId,
    organization_id: organizationId,
    permissions,
  });
}

/**
 * Os catálogos que só esta ONG tem, além dos padrões que o provisionamento
 * já entrega: os bairros da cidade dela, um tipo de ocorrência e um modelo de
 * permissão de nome próprio.
 */
async function ensureCatalogs(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  seed: DevOrganization,
) {
  const now = Date.now();
  for (const nome of seed.bairros) {
    const existing = await ctx.db
      .query("bairros")
      .withIndex("by_organization_and_nome", (q) =>
        q.eq("organization_id", organizationId).eq("nome", nome),
      )
      .unique();
    if (!existing) {
      await ctx.db.insert("bairros", {
        organization_id: organizationId,
        nome,
        ativo: true,
        criado_em: now,
      });
    }
  }

  const type = await ctx.db
    .query("occurrence_types")
    .withIndex("by_organization_and_nome", (q) =>
      q.eq("organization_id", organizationId).eq("nome", seed.occurrenceType.nome),
    )
    .unique();
  if (!type) {
    await ctx.db.insert("occurrence_types", {
      organization_id: organizationId,
      ...seed.occurrenceType,
      ativo: true,
      criado_em: now,
    });
  }

  const templates = await ctx.db
    .query("permission_templates")
    .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
    .collect();
  if (!templates.some((template) => template.nome === seed.permissionTemplate.nome)) {
    await ctx.db.insert("permission_templates", {
      organization_id: organizationId,
      nome: seed.permissionTemplate.nome,
      descricao: seed.permissionTemplate.descricao,
      permissions: templatePermissions(seed.permissionTemplate.base),
      ativo: true,
      criado_em: now,
    });
  }
}

async function findOccurrenceType(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  nome: string,
) {
  const type = await ctx.db
    .query("occurrence_types")
    .withIndex("by_organization_and_nome", (q) =>
      q.eq("organization_id", organizationId).eq("nome", nome),
    )
    .unique();
  if (!type) {
    throw new Error(`Tipo de ocorrência inexistente: ${nome}`);
  }
  return type;
}

/**
 * Cães, pessoas e ocorrências. Só entram numa ONG ainda sem cão: rodar de
 * novo não duplica, e o que alguém cadastrou à mão não é tocado.
 */
async function ensureDomainData(
  ctx: MutationCtx,
  organizationId: Id<"organizations">,
  seed: DevOrganization,
  registradoPor: Id<"users">,
) {
  const anyDog = await ctx.db
    .query("dogs")
    .withIndex("by_organization", (q) => q.eq("organization_id", organizationId))
    .first();
  if (anyDog) {
    return;
  }

  const now = Date.now();
  const firstBairro = await ctx.db
    .query("bairros")
    .withIndex("by_organization_and_nome", (q) =>
      q.eq("organization_id", organizationId).eq("nome", seed.bairros[0]),
    )
    .unique();

  const personIds: Id<"people">[] = [];
  for (const person of seed.people) {
    personIds.push(
      await ctx.db.insert("people", {
        organization_id: organizationId,
        ...person,
        bairro_id: firstBairro?._id,
        criado_em: now,
      }),
    );
  }

  const dogIds: Id<"dogs">[] = [];
  for (const dog of seed.dogs) {
    dogIds.push(
      await ctx.db.insert("dogs", {
        organization_id: organizationId,
        ...dog,
        castrado: false,
        vacinas_em_dia: false,
        criado_em: now,
      }),
    );
  }

  const resgate = await findOccurrenceType(ctx, organizationId, "Resgate na Rua");
  const propria = await findOccurrenceType(
    ctx,
    organizationId,
    seed.occurrenceType.nome,
  );
  await ctx.db.insert("occurrences", {
    organization_id: organizationId,
    dog_id: dogIds[0],
    atribuivel_a_pessoa: false,
    occurrence_type_id: resgate._id,
    gravidade: resgate.gravidade_padrao,
    data_ocorrencia: now,
    bairro_id: firstBairro?._id,
    descricao: `Resgate de ${seed.dogs[0].nome} registrado pelo seed de desenvolvimento.`,
    registrado_por: registradoPor,
    criado_em: now,
  });
  await ctx.db.insert("occurrences", {
    organization_id: organizationId,
    dog_id: dogIds[1],
    pessoa_id: personIds[0],
    atribuivel_a_pessoa: false,
    occurrence_type_id: propria._id,
    gravidade: propria.gravidade_padrao,
    data_ocorrencia: now,
    descricao: `${seed.occurrenceType.nome}: registro do seed de desenvolvimento.`,
    registrado_por: registradoPor,
    criado_em: now,
  });
}

const accountValidator = v.object({
  email: v.string(),
  nome: v.string(),
  organizacao: v.string(),
});

/**
 * Cria (ou completa) as ONGs, seus catálogos e dados, as contas e os vínculos.
 * Devolve as contas para a action criar as credenciais de quem ainda não tem.
 */
export const seedState = internalMutation({
  args: {},
  returns: v.array(accountValidator),
  handler: async (ctx) => {
    const partnerId = await ensureUser(ctx, DEV_PARTNER);
    const accounts: DevAccount[] = [DEV_PARTNER];

    for (const seed of DEV_ORGANIZATIONS) {
      const organizationId = await ensureOrganization(ctx, seed);
      await ensureCatalogs(ctx, organizationId, seed);

      const [admin, voluntario] = staffAccounts(seed);
      const adminId = await ensureUser(ctx, admin);
      const voluntarioId = await ensureUser(ctx, voluntario);
      await ensureMembership(
        ctx,
        adminId,
        organizationId,
        templatePermissions("Administrador ONG"),
      );
      await ensureMembership(
        ctx,
        voluntarioId,
        organizationId,
        templatePermissions("Voluntario de Campo"),
      );
      await ensureMembership(
        ctx,
        partnerId,
        organizationId,
        templatePermissions(seed.partnerTemplate),
      );
      accounts.push(...staffAccounts(seed));

      await ensureDomainData(ctx, organizationId, seed, adminId);
    }

    return accounts;
  },
});

export const hasPasswordAccount = internalQuery({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) =>
        q.eq("provider", "password").eq("providerAccountId", args.email),
      )
      .unique();
    return account !== null;
  },
});

type SeedResult = { organizations: string[]; accounts: string[] };

/**
 * O ponto de entrada: `npx convex run devSeeds:seed '{"password": "..."}'`.
 * Sem `password`, usa `BOOTSTRAP_ADMIN_PASSWORD` do deployment. Todas as
 * contas criadas recebem a mesma senha; conta que já existe mantém a que tem.
 */
export const seed = internalAction({
  args: { password: v.optional(v.string()) },
  returns: v.object({
    organizations: v.array(v.string()),
    accounts: v.array(v.string()),
  }),
  handler: async (ctx, args): Promise<SeedResult> => {
    const password = args.password ?? process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (!password || password.length < 8) {
      throw new Error(
        "Informe a senha das contas de dev (mín. 8 caracteres) ou defina BOOTSTRAP_ADMIN_PASSWORD.",
      );
    }

    const accounts: DevAccount[] = await ctx.runMutation(
      internal.devSeeds.seedState,
      {},
    );
    for (const account of accounts) {
      const existing = await ctx.runQuery(internal.devSeeds.hasPasswordAccount, {
        email: account.email,
      });
      if (existing) continue;
      await createAccount<DataModel>(ctx, {
        provider: "password",
        account: { id: account.email, secret: password },
        profile: { ...account, name: account.nome, ativo: true, criado_em: Date.now() },
      });
    }

    return {
      organizations: DEV_ORGANIZATIONS.map((organization) => organization.slug),
      accounts: accounts.map((account) => account.email),
    };
  },
});
