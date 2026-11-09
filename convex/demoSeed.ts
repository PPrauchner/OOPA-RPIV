/**
 * O reset dos dados de demonstração do multi-tenant (issue #128), no molde do
 * `e2eSeed.ts`: apaga as ONGs de slug `demo-*` e recria cinco delas, com as
 * contas `@demo.oopa` que as interligam, para a apresentação mostrar os
 * requisitos RF33–RF41 e o "não revelar". Os dados vêm de `demoSeedData.ts`.
 *
 * O alcance é o mesmo cuidado do seed de e2e: só o recorte `demo-*` /
 * `@demo.oopa` — o deployment de desenvolvimento é compartilhado, e o resto
 * dele é trabalho de alguém.
 *
 * Tudo aqui é `internal*`, e nada roda sem `DEMO_SEED_ENABLED=true` no
 * ambiente do deployment: `internal*` protege do navegador, não de um
 * `npx convex run --prod` por engano.
 *
 * A senha das contas vem de quem chama, a cada reset — nenhuma credencial
 * fica no repositório.
 */
import {
  createAccount,
  invalidateSessions,
  modifyAccountCredentials,
} from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { DataModel, Doc, Id } from "./_generated/dataModel";
// Builder interno: o reset atravessa as ONGs da demo e as contas que as
// ligam, fora de qualquer sessão de ONG — mesmo caso do seed de e2e.
/* eslint-disable no-restricted-imports -- ver comentário acima */
import {
  internalAction,
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
/* eslint-enable no-restricted-imports */
import {
  DEMO_ACCOUNTS,
  DEMO_ORGANIZATIONS,
  DEMO_SLUG_PREFIX,
  DEMO_VETERINARIAN_EMAIL,
  SERVICE_CATALOG,
  STORY_APPOINTMENTS,
  STORY_CASTRATIONS,
  STORY_FOLLOWUPS,
  STORY_MEDICAL_RECORDS,
  STORY_OCCURRENCES,
  STORY_PUBLIC_REPORTS,
  STORY_RESCUES,
  SUPPLY_CATALOG,
  demoProfilePermissions,
  type AppointmentKey,
  type DemoAccount,
  type DemoOrganization,
  type DogKey,
  type OccurrenceKey,
  type PersonKey,
  type ServiceKey,
  type SupplyKey,
} from "./demoSeedData";
import { validationError } from "./errors";
import {
  addCalendarMonths,
  createInitialAdoptionFollowup,
} from "./lib/adoptionFollowups";
import { insertMembership } from "./lib/memberships";
import {
  buildPersonSnapshot,
  defaultAtribuivelForCategory,
  requireOccurrenceTypeByName,
} from "./lib/occurrences";
import { purgeOrganizationBatch } from "./lib/organizationPurges";
import { applyHistoryForOccurrence } from "./lib/personDogHistory";
import { findOrganizationBySlug, insertOrganization } from "./lib/organizations";
import { generateRawToken, hashToken, INVITE_TTL_MS } from "./lib/tokens";
import { recordAudit } from "./audit";
import { provisionNewOrganization } from "./seeds";

function requireDemoSeedEnabled() {
  if (process.env.DEMO_SEED_ENABLED !== "true") {
    throw new Error(
      "Seed de demonstração desligado neste deployment. No de desenvolvimento: " +
        "npx convex env set DEMO_SEED_ENABLED true",
    );
  }
}

/**
 * Toda ONG de slug `demo-*`, não só as cinco da semente: a sexta, criada ao
 * vivo na apresentação, também sai no próximo reset. O índice por slug lê só
 * esse intervalo — `.` é o caractere seguinte a `-`.
 */
async function listDemoOrganizations(
  ctx: MutationCtx,
): Promise<Doc<"organizations">[]> {
  return await ctx.db
    .query("organizations")
    .withIndex("by_slug", (q) =>
      q.gte("slug", DEMO_SLUG_PREFIX).lt("slug", DEMO_SLUG_PREFIX.slice(0, -1) + "."),
    )
    .collect();
}

const SEEDED_SLUGS = new Set(
  DEMO_ORGANIZATIONS.map((organization) => organization.slug),
);

/**
 * Apaga um lote do que pertence às ONGs da demo. Devolve `true` enquanto
 * ainda houver o que apagar; o reset chama de novo, cada lote na sua
 * transação. As ONGs da semente ficam, vazias, para o `_id` sobreviver ao
 * reset — uma aba aberta na ONG continua valendo. As outras `demo-*` somem.
 */
export const purgeBatch = internalMutation({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    requireDemoSeedEnabled();
    for (const organization of await listDemoOrganizations(ctx)) {
      if (await purgeOrganizationBatch(ctx, organization._id)) {
        return true;
      }
      if (!SEEDED_SLUGS.has(organization.slug)) {
        await ctx.db.delete("organizations", organization._id);
        return true;
      }
    }
    return false;
  },
});

type SeededAccount = {
  email: string;
  nome: string;
  organizacao: string;
  userId: Id<"users">;
  accountExists: boolean;
};

const seededAccountValidator = v.object({
  email: v.string(),
  nome: v.string(),
  organizacao: v.string(),
  userId: v.id("users"),
  accountExists: v.boolean(),
});

/**
 * Recria o estado da demo sobre a base já limpa, e devolve as contas para o
 * reset definir a senha — credencial é coisa do Convex Auth, que só uma
 * action alcança.
 */
export const seedState = internalMutation({
  args: {},
  returns: v.array(seededAccountValidator),
  handler: async (ctx) => {
    requireDemoSeedEnabled();
    const now = Date.now();
    const organizationIds = new Map<string, Id<"organizations">>();
    for (const seed of DEMO_ORGANIZATIONS) {
      const organizationId = await ensureOrganization(ctx, seed, now);
      organizationIds.set(seed.slug, organizationId);
      await provisionNewOrganization(ctx, organizationId);
      await ctx.db.insert("organization_settings", {
        organization_id: organizationId,
        razao_social: seed.nome,
        nome_fantasia: seed.nome,
        cnpj: seed.cnpj,
        cor_marca: seed.corMarca,
        atualizado_em: now,
      });
    }

    const userIds = new Map<string, Id<"users">>();
    for (const account of DEMO_ACCOUNTS) {
      userIds.set(account.email, await ensureAccountUser(ctx, account, now));
    }

    for (const account of DEMO_ACCOUNTS) {
      for (const membership of account.memberships) {
        const organizationId = organizationIds.get(membership.slug)!;
        const seed = DEMO_ORGANIZATIONS.find((item) => item.slug === membership.slug)!;
        await insertDemoMembership(ctx, {
          account,
          userId: userIds.get(account.email)!,
          organizationId,
          template: membership.template,
          pendente: membership.pendente ?? false,
          responsavelId: userIds.get(seed.responsavel)!,
          now,
        });
      }
    }

    for (const seed of DEMO_ORGANIZATIONS) {
      await seedOrganizationData(ctx, {
        seed,
        organizationId: organizationIds.get(seed.slug)!,
        responsavelId: userIds.get(seed.responsavel)!,
        veterinarioId: hasMembership(DEMO_VETERINARIAN_EMAIL, seed.slug)
          ? userIds.get(DEMO_VETERINARIAN_EMAIL)
          : undefined,
        now,
      });
    }

    return await Promise.all(
      DEMO_ACCOUNTS.map(async (account) => ({
        email: account.email,
        nome: account.nome,
        organizacao: accountAffiliation(account),
        userId: userIds.get(account.email)!,
        accountExists:
          (await ctx.db
            .query("authAccounts")
            .withIndex("providerAndAccountId", (q) =>
              q.eq("provider", "password").eq("providerAccountId", account.email),
            )
            .unique()) !== null,
      })),
    );
  },
});

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365 * DAY_MS;

/**
 * O status com que o animal entra. Os outros (adotado, desaparecido,
 * falecido) não se escrevem à mão: saem das ocorrências da história, pelo
 * mesmo `applyHistoryForOccurrence` do registro de verdade.
 */
const INITIAL_DOG_STATUS: Partial<Record<DogKey, Doc<"dogs">["status_atual"]>> = {
  transferido: "transferido",
  comunitario: "comunitario",
};

type OrganizationSeedContext = {
  seed: DemoOrganization;
  organizationId: Id<"organizations">;
  responsavelId: Id<"users">;
  /** Ausente onde a veterinária não tem vínculo: a ONG fica sem atendimentos. */
  veterinarioId?: Id<"users">;
  now: number;
};

function hasMembership(email: string, slug: string): boolean {
  const account = DEMO_ACCOUNTS.find((item) => item.email === email);
  return account?.memberships.some((membership) => membership.slug === slug) ?? false;
}

type SeededIds = {
  bairros: Id<"bairros">[];
  services: Map<ServiceKey, Id<"services">>;
  supplies: Map<SupplyKey, Id<"supplies">>;
  dogs: Map<DogKey, Id<"dogs">>;
  people: Map<PersonKey, Id<"people">>;
  occurrences: Map<OccurrenceKey, Id<"occurrences">>;
};

/**
 * Cadastros primeiro, história depois. A ONG de volume mínimo para nos
 * cadastros; a de metade recebe só os trechos da história cujos animais e
 * pessoas ela tem.
 */
async function seedOrganizationData(ctx: MutationCtx, args: OrganizationSeedContext) {
  const ids = await seedRegistries(ctx, args);
  if (args.seed.volume === "minimo") {
    return;
  }
  await seedOccurrences(ctx, args, ids);
  await seedFollowups(ctx, args, ids);
  await seedPublicReports(ctx, args, ids);
  await seedRescues(ctx, args, ids);
  await seedCastrations(ctx, args, ids);
  if (args.veterinarioId) {
    await seedClinic(ctx, args, ids, args.veterinarioId);
  }
}

async function audit(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  entry: {
    action: string;
    entityType: Parameters<typeof recordAudit>[1]["entityType"];
    entityId: string;
    summary: string;
  },
) {
  await recordAudit(ctx, {
    organizationId: args.organizationId,
    actorUserId: args.responsavelId,
    ...entry,
  });
}

async function seedRegistries(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
): Promise<SeededIds> {
  const { seed, organizationId, responsavelId, now } = args;
  const stamp = { criado_em: now, criado_por: responsavelId };
  const ids: SeededIds = {
    bairros: [],
    services: new Map(),
    supplies: new Map(),
    dogs: new Map(),
    people: new Map(),
    occurrences: new Map(),
  };

  for (const nome of seed.bairros) {
    const bairroId = await ctx.db.insert("bairros", {
      organization_id: organizationId,
      nome,
      ativo: true,
      ...stamp,
    });
    ids.bairros.push(bairroId);
    await audit(ctx, args, {
      action: "bairros.create",
      entityType: "bairro",
      entityId: bairroId,
      summary: `Bairro criado: ${nome}`,
    });
  }

  for (const [key, valor] of entriesOf(seed.servicePrices)) {
    const service = SERVICE_CATALOG[key];
    const serviceId = await ctx.db.insert("services", {
      organization_id: organizationId,
      ...service,
      valor_padrao: valor,
      ativo: true,
      ...stamp,
    });
    ids.services.set(key, serviceId);
    await audit(ctx, args, {
      action: "services.create",
      entityType: "service",
      entityId: serviceId,
      summary: `Serviço criado: ${service.nome}`,
    });
  }

  for (const [key, valor] of entriesOf(seed.supplyPrices)) {
    const supply = SUPPLY_CATALOG[key];
    const supplyId = await ctx.db.insert("supplies", {
      organization_id: organizationId,
      ...supply,
      valor_padrao: valor,
      ativo: true,
      ...stamp,
    });
    ids.supplies.set(key, supplyId);
    await audit(ctx, args, {
      action: "supplies.create",
      entityType: "supply",
      entityId: supplyId,
      summary: `Insumo criado: ${supply.nome}`,
    });
  }

  for (const dog of seed.dogs) {
    const { key, idadeAnos, ...fields } = dog;
    const dogId = await ctx.db.insert("dogs", {
      organization_id: organizationId,
      ...fields,
      data_nascimento_aproximada: now - idadeAnos * YEAR_MS,
      status_atual: INITIAL_DOG_STATUS[key] ?? "na_ong",
      ...stamp,
    });
    ids.dogs.set(key, dogId);
    await audit(ctx, args, {
      action: "dogs.create",
      entityType: "dog",
      entityId: dogId,
      summary: `Animal cadastrado: ${dog.nome}`,
    });
  }

  for (const person of seed.people) {
    const { key, bairro, ...fields } = person;
    const personId = await ctx.db.insert("people", {
      organization_id: organizationId,
      ...fields,
      bairro_id: ids.bairros[bairro],
      ...stamp,
    });
    ids.people.set(key, personId);
    await audit(ctx, args, {
      action: "people.create",
      entityType: "person",
      entityId: personId,
      summary: `Pessoa cadastrada: ${person.nome_completo}`,
    });
  }

  return ids;
}

function entriesOf<Key extends string>(
  record: Readonly<Record<Key, number>> | undefined,
): [Key, number][] {
  if (!record) {
    return [];
  }
  return (Object.keys(record) as Key[]).map((key) => [key, record[key]]);
}

/** Um trecho da história entra quando a ONG tem tudo o que ele cita. */
function hasAll<Key>(
  map: Map<Key, unknown>,
  keys: readonly (Key | undefined)[],
): boolean {
  return keys.every((key) => key === undefined || map.has(key));
}

async function seedOccurrences(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  ids: SeededIds,
) {
  const { organizationId, responsavelId, now } = args;

  for (const [index, story] of STORY_OCCURRENCES.entries()) {
    if (
      !hasAll(ids.dogs, [story.dog]) ||
      !hasAll(ids.people, [story.person, story.newPerson]) ||
      !hasAll(ids.occurrences, [story.original])
    ) {
      continue;
    }

    const type = await requireOccurrenceTypeByName(ctx, organizationId, story.typeName);
    // Lido de novo a cada ocorrência: as anteriores podem ter mudado o tutor.
    const dog = story.dog ? await ctx.db.get("dogs", ids.dogs.get(story.dog)!) : null;
    const newPessoaId = story.newPerson ? ids.people.get(story.newPerson) : undefined;
    // A retificação segue o `rectify`: a pessoa vem da original, e ela nunca é
    // atribuível, para não acender alerta.
    const original = story.original
      ? await ctx.db.get("occurrences", ids.occurrences.get(story.original)!)
      : null;
    const pessoaId = original
      ? original.pessoa_id
      : (newPessoaId ??
        (story.person ? ids.people.get(story.person) : dog?.pessoa_atual_id));
    const occurredAt = now - story.daysAgo * DAY_MS;
    const isAdoption = story.typeName === "Adoção";

    const occurrenceId = await ctx.db.insert("occurrences", {
      organization_id: organizationId,
      dog_id: dog?._id,
      pessoa_id: pessoaId,
      pessoa_snapshot: original
        ? original.pessoa_snapshot
        : pessoaId
          ? await buildPersonSnapshot(ctx, pessoaId)
          : undefined,
      atribuivel_a_pessoa: original
        ? false
        : defaultAtribuivelForCategory(type.categoria),
      occurrence_type_id: type._id,
      gravidade: type.gravidade_padrao,
      data_ocorrencia: occurredAt,
      descricao: story.descricao,
      registrado_por: responsavelId,
      original_id: original?._id,
      adoption_payload: isAdoption
        ? {
            data_adocao: occurredAt,
            numero_termo_adocao: `DEMO-${String(index + 1).padStart(3, "0")}`,
            responsavel_ong_user_id: responsavelId,
            condicoes_adocao:
              "Manter vacinas em dia e receber as visitas de acompanhamento.",
            confirmou_documentos: true,
            confirmou_orientacoes: true,
          }
        : undefined,
      criado_em: occurredAt,
    });
    ids.occurrences.set(story.key, occurrenceId);

    if (dog) {
      await applyHistoryForOccurrence(ctx, {
        dog,
        occurrenceId,
        typeName: story.typeName,
        occurredAt,
        newPessoaId,
      });
    }
    await audit(ctx, args, {
      action: auditActionFor(story),
      entityType: "occurrence",
      entityId: occurrenceId,
      summary: `Ocorrência registrada: ${story.typeName}`,
    });
  }
}

async function seedFollowups(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  ids: SeededIds,
) {
  for (const story of STORY_FOLLOWUPS) {
    const occurrenceId = ids.occurrences.get(story.adoption);
    const adoption = occurrenceId
      ? await ctx.db.get("occurrences", occurrenceId)
      : null;
    if (
      !adoption?.dog_id ||
      !adoption.pessoa_id ||
      !hasAll(ids.occurrences, [story.visit])
    ) {
      continue;
    }

    const base = {
      organizationId: args.organizationId,
      dogId: adoption.dog_id,
      pessoaId: adoption.pessoa_id,
      occurrenceIdAdocao: adoption._id,
      dataAdocao: adoption.data_ocorrencia,
      actorId: args.responsavelId,
    };
    const followupId =
      story.status === "pendente"
        ? await createInitialAdoptionFollowup(ctx, base)
        : await insertClosedFollowup(ctx, base, story, ids);
    await audit(ctx, args, {
      action: "adoptionFollowups.create",
      entityType: "adoption_followup",
      entityId: followupId,
      summary: "Acompanhamento de adoção agendado",
    });
  }
}

async function insertClosedFollowup(
  ctx: MutationCtx,
  base: Parameters<typeof createInitialAdoptionFollowup>[1],
  story: (typeof STORY_FOLLOWUPS)[number],
  ids: SeededIds,
): Promise<Id<"adoption_followups">> {
  const visitId = story.visit ? ids.occurrences.get(story.visit) : undefined;
  const visit = visitId ? await ctx.db.get("occurrences", visitId) : null;
  return await ctx.db.insert("adoption_followups", {
    organization_id: base.organizationId,
    dog_id: base.dogId,
    pessoa_id: base.pessoaId,
    occurrence_id_adocao: base.occurrenceIdAdocao,
    data_prevista: addCalendarMonths(base.dataAdocao, 3),
    sequencia: 1,
    status: story.status,
    tentativas: 1,
    ultima_tentativa_em: visit?.data_ocorrencia,
    resultado: story.resultado,
    ocorrencia_visita_id: visit?._id,
    criado_em: base.dataAdocao,
    criado_por: base.actorId,
  });
}

async function seedPublicReports(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  ids: SeededIds,
) {
  for (const story of STORY_PUBLIC_REPORTS) {
    if (!hasAll(ids.occurrences, [story.generated])) {
      continue;
    }
    const { bairro, generated, daysAgo, ...fields } = story;
    const reportId = await ctx.db.insert("public_reports", {
      organization_id: args.organizationId,
      ...fields,
      bairro_id: ids.bairros[bairro],
      fotos: [],
      occurrence_id_gerada: generated ? ids.occurrences.get(generated) : undefined,
      criado_em: args.now - daysAgo * DAY_MS,
    });
    if (generated) {
      await audit(ctx, args, {
        action: "public_reports.convert_to_occurrence",
        entityType: "public_report",
        entityId: reportId,
        summary: "Denúncia convertida em ocorrência",
      });
    }
  }
}

async function seedRescues(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  ids: SeededIds,
) {
  for (const story of STORY_RESCUES) {
    if (!hasAll(ids.dogs, [story.dog]) || !hasAll(ids.people, [story.solicitante])) {
      continue;
    }
    const { bairro, dog, solicitante, daysAgo, ...fields } = story;
    const criadoEm = args.now - daysAgo * DAY_MS;
    const rescueId = await ctx.db.insert("rescue_requests", {
      organization_id: args.organizationId,
      ...fields,
      solicitante_id: solicitante ? ids.people.get(solicitante) : undefined,
      dog_id: dog ? ids.dogs.get(dog) : undefined,
      bairro_id: ids.bairros[bairro],
      fotos: [],
      criado_por: args.responsavelId,
      criado_em: criadoEm,
      atualizado_em: story.status === "aberta" ? undefined : criadoEm,
    });
    await audit(ctx, args, {
      action: "rescues.create",
      entityType: "rescue_request",
      entityId: rescueId,
      summary: `Resgate registrado: ${story.tipo}`,
    });
  }
}

async function seedCastrations(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  ids: SeededIds,
) {
  for (const story of STORY_CASTRATIONS) {
    if (!hasAll(ids.people, [story.pessoa]) || !hasAll(ids.dogs, [story.dog])) {
      continue;
    }
    const dog = story.dog ? await ctx.db.get("dogs", ids.dogs.get(story.dog)!) : null;
    const animal = dog
      ? {
          nome: dog.nome,
          especie: dog.especie ?? "cao",
          porte: dog.porte,
          sexo: dog.sexo,
          cor: dog.cor_pelagem,
        }
      : story.animal;
    if (!animal) {
      throw new Error("Castração da demo sem animal: informe `dog` ou `animal`.");
    }

    const castrationId = await ctx.db.insert("castration_requests", {
      organization_id: args.organizationId,
      pessoa_id: ids.people.get(story.pessoa)!,
      dog_id: dog?._id,
      animal_descricao: animal,
      data_solicitacao: args.now - story.daysAgo * DAY_MS,
      data_agendada:
        story.agendadaEmDias === undefined
          ? undefined
          : args.now + story.agendadaEmDias * DAY_MS,
      status: story.status,
      criado_por: args.responsavelId,
      criado_em: args.now - story.daysAgo * DAY_MS,
    });
    await audit(ctx, args, {
      action: "castration.create",
      entityType: "castration_request",
      entityId: castrationId,
      summary: `Pedido de castração: ${animal.nome ?? "animal sem nome"}`,
    });
  }
}

/** Atendimentos e prontuários: só onde a veterinária atende. */
async function seedClinic(
  ctx: MutationCtx,
  args: OrganizationSeedContext,
  ids: SeededIds,
  veterinarioId: Id<"users">,
) {
  const { seed, organizationId, now } = args;
  const { servicePrices, supplyPrices } = seed;
  // Os preços só existem onde a veterinária tem vínculo: se os dois dados se
  // desencontrarem, a causa aparece aqui, e não num erro de validator.
  if (!servicePrices || !supplyPrices) {
    throw new Error(
      `ONG da demo com veterinária e sem preços de serviços ou insumos: ${seed.slug}`,
    );
  }
  const appointments = new Map<AppointmentKey, Id<"service_appointments">>();

  for (const story of STORY_APPOINTMENTS) {
    if (!hasAll(ids.dogs, [story.dog]) || !hasAll(ids.people, [story.solicitante])) {
      continue;
    }
    const servicos = story.servicos.map(({ service, quantidade }) => ({
      service_id: ids.services.get(service)!,
      quantidade,
      valor_unitario: servicePrices[service],
    }));
    const insumos = story.insumos.map(({ supply, quantidade }) => ({
      supply_id: ids.supplies.get(supply)!,
      quantidade,
      valor_unitario: supplyPrices[supply],
    }));
    const valorTotal = [...servicos, ...insumos].reduce(
      (total, item) => total + item.quantidade * item.valor_unitario,
      0,
    );

    const appointmentId = await ctx.db.insert("service_appointments", {
      organization_id: organizationId,
      dog_id: ids.dogs.get(story.dog)!,
      solicitante_id: story.solicitante ? ids.people.get(story.solicitante) : undefined,
      veterinario_user_id: veterinarioId,
      tipo_atendimento: story.tipo_atendimento,
      data_atendimento: now + story.emDias * DAY_MS,
      historico: story.historico,
      servicos,
      insumos,
      valor_total: valorTotal,
      status: story.status,
      criado_em: now,
      criado_por: args.responsavelId,
    });
    appointments.set(story.key, appointmentId);
    await audit(ctx, args, {
      action: "appointments.create",
      entityType: "appointment",
      entityId: appointmentId,
      summary: `Atendimento registrado: ${story.tipo_atendimento}`,
    });
  }

  for (const story of STORY_MEDICAL_RECORDS) {
    if (!hasAll(ids.dogs, [story.dog]) || !hasAll(appointments, [story.appointment])) {
      continue;
    }
    const { dog, appointment, daysAgo, ...fields } = story;
    const recordId = await ctx.db.insert("medical_records", {
      organization_id: organizationId,
      ...fields,
      dog_id: ids.dogs.get(dog)!,
      appointment_id: appointment ? appointments.get(appointment) : undefined,
      data_atendimento: now - daysAgo * DAY_MS,
      veterinario_user_id: veterinarioId,
      anexos: [],
      criado_em: now,
      criado_por: veterinarioId,
    });
    await audit(ctx, args, {
      action: "medical_records.create",
      entityType: "medical_record",
      entityId: recordId,
      summary: `Prontuário registrado: ${story.tipo}`,
    });
  }
}

function auditActionFor(story: (typeof STORY_OCCURRENCES)[number]): string {
  if (story.original) {
    return "occurrences.rectify";
  }
  return story.typeName === "Adoção" ? "adoptions.create" : "occurrences.create";
}

/**
 * O vínculo pendente vem com o convite que o sustenta, como o convite de
 * verdade deixaria (`users.createInvite`): é ele que a tela de equipe mostra
 * enquanto ninguém aceita. O token é descartado — o convite da demo existe
 * para ser visto, não aceito.
 */
async function insertDemoMembership(
  ctx: MutationCtx,
  args: {
    account: DemoAccount;
    userId: Id<"users">;
    organizationId: Id<"organizations">;
    template: DemoAccount["memberships"][number]["template"];
    pendente: boolean;
    responsavelId: Id<"users">;
    now: number;
  },
) {
  await insertMembership(ctx, {
    user_id: args.userId,
    organization_id: args.organizationId,
    permissions: demoProfilePermissions(args.template),
    aceite: args.pendente ? "pendente" : "aceito",
    criado_por: args.responsavelId,
  });
  if (!args.pendente) {
    return;
  }

  await ctx.db.insert("user_invites", {
    organization_id: args.organizationId,
    user_id: args.userId,
    email: args.account.email,
    conta_existente: true,
    nome: args.account.nome,
    organizacao: accountAffiliation(args.account),
    token_hash: await hashToken(generateRawToken()),
    expires_at: args.now + INVITE_TTL_MS,
    criado_em: args.now,
    criado_por: args.responsavelId,
  });
  await recordAudit(ctx, {
    organizationId: args.organizationId,
    actorUserId: args.responsavelId,
    action: "users.invite",
    entityType: "user",
    entityId: args.userId,
    summary: `Convite enviado para ${args.account.email}`,
  });
}

/**
 * A afiliação em texto livre de `users.organizacao` é só exibição: a da
 * primeira ONG do vínculo, ou a plataforma para quem não tem nenhum.
 */
function accountAffiliation(account: DemoAccount): string {
  const first = account.memberships[0];
  const organization = DEMO_ORGANIZATIONS.find((item) => item.slug === first?.slug);
  return organization?.nome ?? "Plataforma OOPA";
}

/**
 * Sem ONG escolhida (`active_organization_id` vazio): ao entrar, a conta cai
 * sempre na resolução pelos vínculos, que é o que o roteiro mostra.
 */
async function ensureAccountUser(
  ctx: MutationCtx,
  account: DemoAccount,
  now: number,
): Promise<Id<"users">> {
  const existing = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", account.email))
    .unique();
  const fields = {
    nome: account.nome,
    name: account.nome,
    organizacao: accountAffiliation(account),
    ativo: true,
    platform_admin: account.platformAdmin ?? false,
    veterinario: account.veterinario ?? false,
    active_organization_id: undefined,
  };

  if (existing) {
    await ctx.db.patch("users", existing._id, { ...fields, atualizado_em: now });
    return existing._id;
  }
  return await ctx.db.insert("users", {
    ...fields,
    email: account.email,
    criado_em: now,
  });
}

async function ensureOrganization(
  ctx: MutationCtx,
  seed: DemoOrganization,
  now: number,
): Promise<Id<"organizations">> {
  const existing = await findOrganizationBySlug(ctx, seed.slug);
  const organizationId =
    existing?._id ??
    (await insertOrganization(ctx, {
      slug: seed.slug,
      nome: seed.nome,
      cidade: seed.cidade,
      cnpj: seed.cnpj,
    }));
  await ctx.db.patch("organizations", organizationId, {
    nome: seed.nome,
    cidade: seed.cidade,
    cnpj: seed.cnpj,
    situacao: seed.situacao,
    atualizado_em: now,
  });
  return organizationId;
}

/**
 * O ponto de entrada: `npx convex run demoSeed:reset '{"password": "..."}'`.
 * Todas as contas `@demo.oopa` ficam com a mesma senha, e as sessões antigas
 * caem — o login de um ensaio não sobrevive ao reset.
 */
export const reset = internalAction({
  args: { password: v.string() },
  returns: v.object({
    organizations: v.array(v.string()),
    accounts: v.array(v.string()),
  }),
  handler: async (
    ctx,
    args,
  ): Promise<{ organizations: string[]; accounts: string[] }> => {
    requireDemoSeedEnabled();
    if (args.password.length < 8) {
      throw validationError("Senha deve ter pelo menos 8 caracteres.");
    }

    // Anotados: chamar funções do próprio arquivo sem o tipo explícito
    // fecha um ciclo de inferência que degrada o `api` inteiro para `any`.
    let more: boolean = true;
    while (more) {
      more = await ctx.runMutation(internal.demoSeed.purgeBatch, {});
    }
    const accounts: SeededAccount[] = await ctx.runMutation(
      internal.demoSeed.seedState,
      {},
    );

    for (const seeded of accounts) {
      const account = { id: seeded.email, secret: args.password };
      if (seeded.accountExists) {
        await modifyAccountCredentials<DataModel>(ctx, {
          provider: "password",
          account,
        });
        await invalidateSessions<DataModel>(ctx, { userId: seeded.userId });
      } else {
        await createAccount<DataModel>(ctx, {
          provider: "password",
          account,
          profile: {
            email: seeded.email,
            name: seeded.nome,
            nome: seeded.nome,
            organizacao: seeded.organizacao,
            ativo: true,
            criado_em: Date.now(),
          },
        });
      }
    }

    return {
      organizations: DEMO_ORGANIZATIONS.map((organization) => organization.slug),
      accounts: accounts.map((account) => account.email),
    };
  },
});
