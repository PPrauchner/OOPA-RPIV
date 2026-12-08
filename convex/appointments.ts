import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { privateFilePath, registerPrivateFile } from "./lib/privateFiles";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
// Builder interno (ADR 0001, issue #72): `authorizeNotaFiscalParse` é chamada
// pela action `parseNotaFiscal`, que não tem `ctx.db`. Ela autentica o ator e
// valida o arquivo do storage; não lê tabela de domínio.
// eslint-disable-next-line no-restricted-imports -- ver comentário acima
import { action, internalQuery } from "./_generated/server";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import type { OrgMutationCtx, OrgQueryCtx } from "./lib/orgFunctions";
import { recordAudit } from "./audit";
import {
  appointmentStatusValidator,
  appointmentTypeValidator,
  dogSpeciesValidator,
  serviceCategoryValidator,
  supplyCategoryValidator,
} from "./domainValidators";
import { conflict, notFound, validationError } from "./errors";
import { getCurrentUser, requireAnyPermission, requirePermission } from "./lib/auth";
import { isActiveOrganizationMember, listOrganizationUsers } from "./lib/memberships";
import { validateNotaFiscalStorage } from "./lib/storage";
import { fanOutNotification } from "./lib/notifications";
import { normalizePaginationOpts } from "./lib/pagination";
import { hasPermission } from "./permissions";
import { parseNfeXml } from "./lib/nfe";
import { ServiceItemRepository } from "./domain/repositories/ServiceItemRepository";
import { SupplyRepository } from "./domain/repositories/SupplyRepository";
import { ServiceAppointmentRepository } from "./domain/repositories/ServiceAppointmentRepository";
import { ServiceAppointmentValidator } from "./domain/validation/ServiceAppointmentValidator";
import { ServiceAppointment } from "./domain/entities/ServiceAppointment";
import { AppointmentItem } from "./domain/valueObjects/AppointmentItem";
import { VitalSigns } from "./domain/valueObjects/VitalSigns";
import { MedicalRecord } from "./domain/entities/MedicalRecord";

const serviceLineInputValidator = v.object({
  service_id: v.id("services"),
  quantidade: v.number(),
  valor_unitario: v.number(),
});

const supplyLineInputValidator = v.object({
  supply_id: v.id("supplies"),
  quantidade: v.number(),
  valor_unitario: v.number(),
});

const medicalRecordInputValidator = v.object({
  anamnese: v.optional(v.string()),
  diagnostico: v.optional(v.string()),
  procedimentos: v.optional(v.string()),
  medicamentos: v.optional(v.string()),
  peso_kg: v.optional(v.number()),
  temperatura_c: v.optional(v.number()),
  anexos: v.optional(v.array(v.id("_storage"))),
});

const dogSummaryValidator = v.object({
  _id: v.id("dogs"),
  nome: v.string(),
  especie: v.optional(dogSpeciesValidator),
  microchip: v.optional(v.string()),
});

const personSummaryValidator = v.object({
  _id: v.id("people"),
  nome_completo: v.string(),
});

const veterinarianSummaryValidator = v.object({
  _id: v.id("users"),
  nome: v.string(),
  email: v.optional(v.string()),
});

const serviceItemValidator = v.object({
  service_id: v.id("services"),
  nome: v.string(),
  categoria: serviceCategoryValidator,
  quantidade: v.number(),
  valor_unitario: v.number(),
  subtotal: v.number(),
});

const supplyItemValidator = v.object({
  supply_id: v.id("supplies"),
  nome: v.string(),
  categoria: supplyCategoryValidator,
  unidade_medida: v.optional(v.string()),
  quantidade: v.number(),
  valor_unitario: v.number(),
  subtotal: v.number(),
});

const medicalRecordValidator = v.object({
  _id: v.id("medical_records"),
  appointment_id: v.optional(v.id("service_appointments")),
  data_atendimento: v.number(),
  tipo: appointmentTypeValidator,
  veterinario: veterinarianSummaryValidator,
  anamnese: v.optional(v.string()),
  diagnostico: v.optional(v.string()),
  procedimentos: v.optional(v.string()),
  medicamentos: v.optional(v.string()),
  peso_kg: v.optional(v.number()),
  temperatura_c: v.optional(v.number()),
  anexos_urls: v.array(v.string()),
});

const appointmentListItemValidator = v.object({
  _id: v.id("service_appointments"),
  data_atendimento: v.number(),
  tipo_atendimento: appointmentTypeValidator,
  status: appointmentStatusValidator,
  historico: v.string(),
  valor_total: v.number(),
  nota_fiscal_numero: v.optional(v.string()),
  nota_fiscal_valor: v.optional(v.number()),
  data_emissao_nota_fiscal: v.optional(v.number()),
  nota_fiscal_url: v.union(v.string(), v.null()),
  dog: v.union(dogSummaryValidator, v.null()),
  solicitante: v.union(personSummaryValidator, v.null()),
  veterinario: veterinarianSummaryValidator,
});

const appointmentDetailValidator = v.object({
  ...appointmentListItemValidator.fields,
  servicos: v.array(serviceItemValidator),
  insumos: v.array(supplyItemValidator),
  desconto_valor: v.number(),
  medical_record: v.union(medicalRecordValidator, v.null()),
});

const medicalRecordListItemValidator = v.object({
  _id: v.id("medical_records"),
  appointment_id: v.optional(v.id("service_appointments")),
  data_atendimento: v.number(),
  tipo: appointmentTypeValidator,
  veterinario: veterinarianSummaryValidator,
  anamnese: v.optional(v.string()),
  diagnostico: v.optional(v.string()),
  procedimentos: v.optional(v.string()),
  medicamentos: v.optional(v.string()),
  peso_kg: v.optional(v.number()),
  temperatura_c: v.optional(v.number()),
  anexos_urls: v.array(v.string()),
});

const nfeParseResultValidator = v.object({
  sucesso: v.boolean(),
  numero: v.union(v.string(), v.null()),
  data_emissao: v.union(v.number(), v.null()),
  valor_total: v.union(v.number(), v.null()),
  mensagem: v.union(v.string(), v.null()),
});

const appointmentTypeForMedicalRecord = new Set([
  "consulta",
  "vacina",
  "cirurgia",
  "exame",
  "castracao",
  "emergencia",
]);

function normalizeOptionalText(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function assertNonNegativeMoney(value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw validationError("Os valores devem ser números maiores ou iguais a zero.");
  }
}

function assertDate(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw validationError(`${label} inválida.`);
  }
}

async function getAppointmentOrThrow(
  ctx: OrgQueryCtx | OrgMutationCtx,
  appointmentId: Id<"service_appointments">,
) {
  const repository = new ServiceAppointmentRepository(ctx, ctx.organizationId);
  const appointment = await repository.findById(appointmentId);
  if (!appointment) {
    throw notFound("Atendimento");
  }
  return appointment;
}

async function buildVeterinarianSummary(
  repository: ServiceAppointmentRepository,
  userId: Id<"users">,
) {
  const user = await repository.findUser(userId);
  return {
    _id: userId,
    nome: user?.nome ?? "Usuário removido",
    email: user?.email,
  };
}

async function buildAppointmentListItem(
  ctx: Parameters<typeof getCurrentUser>[0],
  repository: ServiceAppointmentRepository,
  appointment: Doc<"service_appointments">,
) {
  const [dog, person, veterinarian, notaFiscalUrl] = await Promise.all([
    repository.findDog(appointment.dog_id),
    appointment.solicitante_id
      ? repository.findPerson(appointment.solicitante_id)
      : null,
    buildVeterinarianSummary(repository, appointment.veterinario_user_id),
    appointment.nota_fiscal_storage_id
      ? privateFilePath(ctx, appointment.organization_id, appointment.nota_fiscal_storage_id, "appointment_document")
      : null,
  ]);

  return {
    _id: appointment._id,
    data_atendimento: appointment.data_atendimento,
    tipo_atendimento: appointment.tipo_atendimento,
    status: appointment.status,
    historico: appointment.historico,
    valor_total: appointment.valor_total,
    nota_fiscal_numero: appointment.nota_fiscal_numero,
    nota_fiscal_valor: appointment.nota_fiscal_valor,
    data_emissao_nota_fiscal: appointment.data_emissao_nota_fiscal,
    nota_fiscal_url: notaFiscalUrl,
    dog: dog
      ? {
          _id: dog._id,
          nome: dog.nome,
          especie: dog.especie,
          microchip: dog.microchip,
        }
      : null,
    solicitante: person
      ? { _id: person._id, nome_completo: person.nome_completo }
      : null,
    veterinario: veterinarian,
  };
}

async function buildMedicalRecord(
  ctx: Parameters<typeof getCurrentUser>[0],
  repository: ServiceAppointmentRepository,
  record: Doc<"medical_records">,
) {
  const [veterinario, anexosUrls] = await Promise.all([
    buildVeterinarianSummary(repository, record.veterinario_user_id),
    Promise.all(record.anexos.map((storageId) => privateFilePath(ctx, record.organization_id, storageId, "medical_attachment"))).then(
      (urls) => urls.filter((url): url is string => Boolean(url)),
    ),
  ]);

  return {
    _id: record._id,
    appointment_id: record.appointment_id,
    data_atendimento: record.data_atendimento,
    tipo: record.tipo,
    veterinario,
    anamnese: record.anamnese,
    diagnostico: record.diagnostico,
    procedimentos: record.procedimentos,
    medicamentos: record.medicamentos,
    peso_kg: record.peso_kg,
    temperatura_c: record.temperatura_c,
    anexos_urls: anexosUrls,
  };
}

export const list = orgQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(appointmentStatusValidator),
    dogId: v.optional(v.id("dogs")),
    solicitanteId: v.optional(v.id("people")),
    inicio: v.optional(v.number()),
    fim: v.optional(v.number()),
  },
  returns: v.object({
    page: v.array(appointmentListItemValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.read");

    if (args.inicio !== undefined && args.fim !== undefined && args.inicio > args.fim) {
      throw validationError("O período informado é inválido.");
    }

    const repository = new ServiceAppointmentRepository(ctx, organizationId);
    const result = await repository.list(normalizePaginationOpts(args.paginationOpts), args);
    const page = await Promise.all(
      result.page.map((appointment) => buildAppointmentListItem(ctx, repository, appointment)),
    );

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const get = orgQuery({
  args: { appointmentId: v.id("service_appointments") },
  returns: appointmentDetailValidator,
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.read");
    const appointment = await getAppointmentOrThrow(ctx, args.appointmentId);
    const appointmentRepository = new ServiceAppointmentRepository(ctx, organizationId);
    const summary = await buildAppointmentListItem(ctx, appointmentRepository, appointment);

    const [services, supplies, record] = await Promise.all([
      Promise.all(
        appointment.servicos.map(async (line) => {
          const service = await appointmentRepository.findService(line.service_id);
          return {
            service_id: line.service_id,
            nome: service?.nome ?? "Serviço removido",
            categoria: service?.categoria ?? "outro",
            quantidade: line.quantidade,
            valor_unitario: line.valor_unitario,
            subtotal: roundMoney(line.quantidade * line.valor_unitario),
          };
        }),
      ),
      Promise.all(
        appointment.insumos.map(async (line) => {
          const supply = await appointmentRepository.findSupply(line.supply_id);
          return {
            supply_id: line.supply_id,
            nome: supply?.nome ?? "Insumo removido",
            categoria: supply?.categoria ?? "outro",
            unidade_medida: supply?.unidade_medida,
            quantidade: line.quantidade,
            valor_unitario: line.valor_unitario,
            subtotal: roundMoney(line.quantidade * line.valor_unitario),
          };
        }),
      ),
      appointmentRepository.findMedicalRecord(appointment._id),
    ]);

    return {
      ...summary,
      servicos: services,
      insumos: supplies,
      desconto_valor: appointment.desconto_valor ?? 0,
      medical_record: record ? await buildMedicalRecord(ctx, appointmentRepository, record) : null,
    };
  },
});

export const listVeterinarians = orgQuery({
  args: {},
  returns: v.array(veterinarianSummaryValidator),
  handler: async (ctx) => {
    const { user: actor, organizationId } = ctx;
    requireAnyPermission(actor, ["appointments.read", "appointments.create"]);

    const users = await listOrganizationUsers(ctx, organizationId);

    return users
      .filter((user) => user.veterinario === true)
      .sort((left, right) => left.nome.localeCompare(right.nome, "pt-BR"))
      .map((user) => ({ _id: user._id, nome: user.nome, email: user.email }));
  },
});

export const listMedicalRecordsByDog = orgQuery({
  args: {
    dogId: v.id("dogs"),
    paginationOpts: paginationOptsValidator,
  },
  returns: v.object({
    page: v.array(medicalRecordListItemValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.read");
    const repository = new ServiceAppointmentRepository(ctx, organizationId);
    const result = await repository.listMedicalRecords(
      args.dogId,
      normalizePaginationOpts(args.paginationOpts),
    );
    const page = await Promise.all(
      result.page.map((record) => buildMedicalRecord(ctx, repository, record)),
    );

    return {
      page,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const create = orgMutation({
  args: {
    dogId: v.id("dogs"),
    solicitanteId: v.optional(v.id("people")),
    veterinarioUserId: v.id("users"),
    tipoAtendimento: appointmentTypeValidator,
    dataAtendimento: v.number(),
    historico: v.string(),
    servicos: v.array(serviceLineInputValidator),
    insumos: v.array(supplyLineInputValidator),
    descontoValor: v.optional(v.number()),
    notaFiscalStorageId: v.optional(v.id("_storage")),
    notaFiscalNumero: v.optional(v.string()),
    notaFiscalValor: v.optional(v.number()),
    dataEmissaoNotaFiscal: v.optional(v.number()),
  },
  returns: v.id("service_appointments"),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.create");

    const repository = new ServiceAppointmentRepository(ctx, organizationId);
    const dog = await repository.findDog(args.dogId);
    if (!dog) {
      throw notFound("Animal");
    }
    if (args.solicitanteId && !(await repository.findPerson(args.solicitanteId))) {
      throw notFound("Pessoa solicitante");
    }

    // Da equipe **desta** ONG, pelo vinculo — o mesmo criterio da lista de
    // veterinarios. A conta segue ativa em quem saiu daqui, e o texto livre de
    // `users.organizacao` nao diz de qual ONG a pessoa e.
    const veterinarian = await repository.findUser(args.veterinarioUserId);
    if (
      !veterinarian ||
      !(await isActiveOrganizationMember(ctx, veterinarian, organizationId))
    ) {
      throw validationError("Selecione um veterinário ativo da organização.");
    }
    if (veterinarian.veterinario !== true) {
      throw validationError("O usuário selecionado não está marcado como veterinário.");
    }

    const historico = args.historico.trim();
    if (!historico) {
      throw validationError("O histórico do atendimento é obrigatório.");
    }
    assertDate(args.dataAtendimento, "Data do atendimento");

    const validator = new ServiceAppointmentValidator(
      new ServiceItemRepository(ctx, organizationId),
      new SupplyRepository(ctx, organizationId),
    );
    const services = await validator.validateServices(args.servicos);
    const supplies = await validator.validateSupplies(args.insumos);
    const desconto = args.descontoValor ?? 0;
    assertNonNegativeMoney(desconto);

    const subtotal =
      services.reduce(
        (total, { line }) => total + line.quantidade * line.valor_unitario,
        0,
      ) +
      supplies.reduce(
        (total, { line }) => total + line.quantidade * line.valor_unitario,
        0,
      );
    if (desconto > subtotal) {
      throw validationError("O desconto não pode ser maior que o subtotal.");
    }

    if (args.notaFiscalStorageId) {
      await validateNotaFiscalStorage(ctx, args.notaFiscalStorageId);
      await registerPrivateFile(ctx, organizationId, args.notaFiscalStorageId, "appointment_document");
    }
    if (args.notaFiscalValor !== undefined) {
      assertNonNegativeMoney(args.notaFiscalValor);
    }
    if (args.dataEmissaoNotaFiscal !== undefined) {
      assertDate(args.dataEmissaoNotaFiscal, "Data de emissão da nota fiscal");
    }

    const appointment = new ServiceAppointment({
      dogId: args.dogId,
      solicitanteId: args.solicitanteId,
      veterinarioUserId: args.veterinarioUserId,
      tipoAtendimento: args.tipoAtendimento,
      dataAtendimento: args.dataAtendimento,
      historico,
      servicos: args.servicos.map(line => new AppointmentItem({ id: line.service_id, quantidade: line.quantidade, valorUnitario: line.valor_unitario })),
      insumos: args.insumos.map(line => new AppointmentItem({ id: line.supply_id, quantidade: line.quantidade, valorUnitario: line.valor_unitario })),
      descontoValor: desconto,
    });
    const appointmentId = await repository.save(appointment, actor._id, {
      notaFiscalStorageId: args.notaFiscalStorageId,
      notaFiscalNumero: normalizeOptionalText(args.notaFiscalNumero),
      notaFiscalValor: args.notaFiscalValor === undefined ? undefined : roundMoney(args.notaFiscalValor),
      dataEmissaoNotaFiscal: args.dataEmissaoNotaFiscal,
    });

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "appointments.create",
      entityType: "appointment",
      entityId: appointmentId,
      summary: `Atendimento criado para ${dog.nome}`,
      metadata: {
        valor_total: roundMoney(subtotal - desconto),
        nota_fiscal_anexada: Boolean(args.notaFiscalStorageId),
      },
    });

    if (args.notaFiscalStorageId) {
      await recordAudit(ctx, {
        organizationId,
        actorUserId: actor._id,
        action: "appointments.nota_fiscal_upload",
        entityType: "appointment",
        entityId: appointmentId,
        summary: `Nota fiscal anexada ao atendimento de ${dog.nome}`,
      });
    }

    return appointmentId;
  },
});

export const complete = orgMutation({
  args: {
    appointmentId: v.id("service_appointments"),
    medicalRecord: v.optional(medicalRecordInputValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.manage");
    const appointment = await getAppointmentOrThrow(ctx, args.appointmentId);
    if (appointment.status === "cancelado") {
      throw conflict("Um atendimento cancelado não pode ser concluído.");
    }

    const medicalRecord = args.medicalRecord;
    if (medicalRecord?.peso_kg !== undefined) {
      if (!Number.isFinite(medicalRecord.peso_kg) || medicalRecord.peso_kg <= 0) {
        throw validationError("O peso deve ser maior que zero.");
      }
    }
    if (medicalRecord?.temperatura_c !== undefined) {
      if (
        !Number.isFinite(medicalRecord.temperatura_c) ||
        medicalRecord.temperatura_c <= 0
      ) {
        throw validationError("A temperatura deve ser maior que zero.");
      }
    }

    const appointmentRepository = new ServiceAppointmentRepository(ctx, organizationId);
    const wasCompleted = appointment.status === "realizado";
    let medicalRecordId: Id<"medical_records"> | null = null;
    const isClinical = appointmentTypeForMedicalRecord.has(
      appointment.tipo_atendimento,
    );
    if (isClinical) {
      const existingRecord = await appointmentRepository.findMedicalRecord(appointment._id);
      const anexos = medicalRecord?.anexos ?? existingRecord?.anexos ?? [];
      for (const storageId of anexos) {
        await registerPrivateFile(ctx, organizationId, storageId, "medical_attachment");
      }
      const record = new MedicalRecord({
        id: existingRecord?._id,
        dogId: appointment.dog_id,
        appointmentId: appointment._id,
        dataAtendimento: appointment.data_atendimento,
        tipo: appointment.tipo_atendimento,
        veterinarioUserId: appointment.veterinario_user_id,
        anamnese: normalizeOptionalText(medicalRecord?.anamnese),
        diagnostico: normalizeOptionalText(medicalRecord?.diagnostico),
        procedimentos: normalizeOptionalText(medicalRecord?.procedimentos),
        medicamentos: normalizeOptionalText(medicalRecord?.medicamentos),
        sinaisVitais: new VitalSigns(medicalRecord?.peso_kg, medicalRecord?.temperatura_c),
        anexos,
      });
      medicalRecordId = await appointmentRepository.complete(appointment._id, record, actor._id);
    } else {
      await appointmentRepository.complete(appointment._id, undefined, actor._id);
    }

    const dog = await appointmentRepository.findDog(appointment.dog_id);
    let notified = 0;
    if (!wasCompleted && dog && !dog.microchip) {
      notified = await fanOutNotification(ctx, {
        organizationId,
        shouldNotify: (user) => hasPermission(user.permissions, "dogs.edit"),
        tipo: "microchip_pendente",
        titulo: "Microchip pendente após atendimento",
        mensagem: `O atendimento de ${dog.nome} foi concluído, mas o animal ainda não tem microchip cadastrado.`,
        entidade_tipo: "dog",
        entidade_id: dog._id,
      });
    }

    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "appointments.complete",
      entityType: "appointment",
      entityId: appointment._id,
      summary: `Atendimento concluído${dog ? `: ${dog.nome}` : ""}`,
      metadata: {
        prontuario_id: medicalRecordId,
        microchip_pendente_notificado: notified,
      },
    });

    return null;
  },
});

export const cancel = orgMutation({
  args: { appointmentId: v.id("service_appointments") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user: actor, organizationId } = ctx;
    requirePermission(actor, "appointments.manage");
    const appointment = await getAppointmentOrThrow(ctx, args.appointmentId);
    const repository = new ServiceAppointmentRepository(ctx, organizationId);
    if (appointment.status === "realizado") {
      throw conflict("Um atendimento realizado não pode ser cancelado.");
    }
    if (appointment.status === "cancelado") {
      return null;
    }

    await repository.cancel(appointment._id, actor._id);
    await recordAudit(ctx, {
      organizationId,
      actorUserId: actor._id,
      action: "appointments.cancel",
      entityType: "appointment",
      entityId: appointment._id,
      summary: "Atendimento cancelado",
    });
    return null;
  },
});

export const authorizeNotaFiscalParse = internalQuery({
  args: { storageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await getCurrentUser(ctx);
    requirePermission(actor, "appointments.create");
    await validateNotaFiscalStorage(ctx, args.storageId);
    return null;
  },
});

export const parseNotaFiscal = action({
  args: { storageId: v.id("_storage") },
  returns: nfeParseResultValidator,
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.appointments.authorizeNotaFiscalParse, {
      storageId: args.storageId,
    });
    const file = await ctx.storage.get(args.storageId);
    if (!file) {
      throw notFound("Nota fiscal");
    }

    return parseNfeXml(await file.text());
  },
});
