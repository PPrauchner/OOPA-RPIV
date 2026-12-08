import type { Doc, Id } from "../../_generated/dataModel";
import type { PaginationOptions } from "convex/server";
import type { OrgMutationCtx, OrgQueryCtx } from "../../lib/orgFunctions";
import type { MedicalRecord } from "../entities/MedicalRecord";
import type { ServiceAppointment } from "../entities/ServiceAppointment";
import type { ServiceAppointmentLookup } from "./ServiceAppointmentLookup";
import type { ServiceAppointmentWriter } from "./ServiceAppointmentWriter";

export type AppointmentInvoice = {
  notaFiscalStorageId?: Id<"_storage">;
  notaFiscalNumero?: string;
  notaFiscalValor?: number;
  dataEmissaoNotaFiscal?: number;
};

type Ctx = OrgQueryCtx | OrgMutationCtx;

export class ServiceAppointmentRepository implements ServiceAppointmentLookup, ServiceAppointmentWriter {
  private readonly ctx: Ctx;
  private readonly organizationId: Id<"organizations">;
  public constructor(ctx: Ctx, organizationId: Id<"organizations">) { this.ctx = ctx; this.organizationId = organizationId; }

  public findById(id: Id<"service_appointments">): Promise<Doc<"service_appointments"> | null> {
    return this.ctx.db.get("service_appointments", id);
  }

  public findMedicalRecord(id: Id<"service_appointments">): Promise<Doc<"medical_records"> | null> {
    return this.ctx.db.query("medical_records").withIndex("by_organization_and_appointment", q => q.eq("organization_id", this.organizationId).eq("appointment_id", id)).unique();
  }

  public findService(id: Id<"services">): Promise<Doc<"services"> | null> { return this.ctx.db.get("services", id); }
  public findSupply(id: Id<"supplies">): Promise<Doc<"supplies"> | null> { return this.ctx.db.get("supplies", id); }
  public findDog(id: Id<"dogs">): Promise<Doc<"dogs"> | null> { return this.ctx.db.get("dogs", id); }
  public findPerson(id: Id<"people">): Promise<Doc<"people"> | null> { return this.ctx.db.get("people", id); }
  public findUser(id: Id<"users">): Promise<Doc<"users"> | null> { return this.ctx.db.get("users", id); }

  public async listMedicalRecords(dogId: Id<"dogs">, paginationOpts: PaginationOptions) {
    return this.ctx.db.query("medical_records")
      .withIndex("by_organization_and_dog_and_date", q => q.eq("organization_id", this.organizationId).eq("dog_id", dogId))
      .order("desc")
      .paginate(paginationOpts);
  }

  public async list(
    paginationOpts: PaginationOptions,
    filters: { status?: Doc<"service_appointments">["status"]; dogId?: Id<"dogs">; solicitanteId?: Id<"people">; inicio?: number; fim?: number },
  ) {
    const appointments = this.ctx.db.query("service_appointments");
    const dogId = filters.dogId;
    const solicitanteId = filters.solicitanteId;
    const status = filters.status;
    const query = dogId
      ? appointments.withIndex("by_organization_and_dog_and_date", q => q.eq("organization_id", this.organizationId).eq("dog_id", dogId))
      : solicitanteId
        ? appointments.withIndex("by_organization_and_person_and_date", q => q.eq("organization_id", this.organizationId).eq("solicitante_id", solicitanteId))
        : status
          ? appointments.withIndex("by_organization_and_status_and_date", q => q.eq("organization_id", this.organizationId).eq("status", status))
          : appointments.withIndex("by_organization_and_date", q => {
              const scoped = q.eq("organization_id", this.organizationId);
              return filters.inicio !== undefined && filters.fim !== undefined
                ? scoped.gte("data_atendimento", filters.inicio).lte("data_atendimento", filters.fim)
                : filters.inicio !== undefined
                  ? scoped.gte("data_atendimento", filters.inicio)
                  : filters.fim !== undefined
                    ? scoped.lte("data_atendimento", filters.fim)
                    : scoped;
            });
    const result = await query.order("desc").paginate(paginationOpts);
    const page = result.page.filter(item =>
      (!filters.dogId || item.dog_id === filters.dogId) &&
      (!filters.solicitanteId || item.solicitante_id === filters.solicitanteId) &&
      (!filters.status || item.status === filters.status) &&
      (filters.inicio === undefined || item.data_atendimento >= filters.inicio) &&
      (filters.fim === undefined || item.data_atendimento <= filters.fim),
    );
    return { ...result, page };
  }

  public save(appointment: ServiceAppointment, actorId: Id<"users">, invoice: AppointmentInvoice = {}): Promise<Id<"service_appointments">> {
    return (this.ctx.db as OrgMutationCtx["db"]).insert("service_appointments", {
      organization_id: this.organizationId,
      dog_id: appointment.dogId,
      solicitante_id: appointment.solicitanteId,
      veterinario_user_id: appointment.veterinarioUserId,
      tipo_atendimento: appointment.tipoAtendimento as never,
      data_atendimento: appointment.dataAtendimento,
      historico: appointment.historico,
      servicos: appointment.servicos.map(item => ({ service_id: item.id as Id<"services">, quantidade: item.quantidade, valor_unitario: item.valorUnitario.value })),
      insumos: appointment.insumos.map(item => ({ supply_id: item.id as Id<"supplies">, quantidade: item.quantidade, valor_unitario: item.valorUnitario.value })),
      desconto_valor: appointment.descontoValor.value,
      valor_total: appointment.total().value,
      nota_fiscal_storage_id: invoice.notaFiscalStorageId,
      nota_fiscal_numero: invoice.notaFiscalNumero,
      nota_fiscal_valor: invoice.notaFiscalValor,
      data_emissao_nota_fiscal: invoice.dataEmissaoNotaFiscal,
      status: appointment.status,
      criado_em: Date.now(),
      criado_por: actorId,
    });
  }

  public async complete(appointmentId: Id<"service_appointments">, record: MedicalRecord | undefined, actorId: Id<"users">): Promise<Id<"medical_records"> | null> {
    await (this.ctx.db as OrgMutationCtx["db"]).patch(appointmentId, { status: "realizado", atualizado_em: Date.now(), atualizado_por: actorId });
    if (!record) return null;
    const fields = { dog_id: record.dogId, appointment_id: record.appointmentId, data_atendimento: record.dataAtendimento, tipo: record.tipo as never, veterinario_user_id: record.veterinarioUserId, anamnese: record.anamnese, diagnostico: record.diagnostico, procedimentos: record.procedimentos, medicamentos: record.medicamentos, peso_kg: record.sinaisVitais?.pesoKg, temperatura_c: record.sinaisVitais?.temperaturaC, anexos: record.anexos };
    const existing = await this.findMedicalRecord(appointmentId);
    if (existing) { await (this.ctx.db as OrgMutationCtx["db"]).patch(existing._id, { ...fields, atualizado_em: Date.now(), atualizado_por: actorId }); return existing._id; }
    return (this.ctx.db as OrgMutationCtx["db"]).insert("medical_records", { organization_id: this.organizationId, ...fields, criado_em: Date.now(), criado_por: actorId });
  }

  public async cancel(appointmentId: Id<"service_appointments">, actorId: Id<"users">): Promise<void> {
    await (this.ctx.db as OrgMutationCtx["db"]).patch(appointmentId, { status: "cancelado", atualizado_em: Date.now(), atualizado_por: actorId });
  }
}
