import type { Id } from "../../_generated/dataModel";
import type { MedicalRecord } from "../entities/MedicalRecord";
import type { ServiceAppointment } from "../entities/ServiceAppointment";

export interface ServiceAppointmentWriter {
  save(appointment: ServiceAppointment, actorId: Id<"users">): Promise<Id<"service_appointments">>;
  complete(appointmentId: Id<"service_appointments">, record: MedicalRecord | undefined, actorId: Id<"users">): Promise<Id<"medical_records"> | null>;
  cancel(appointmentId: Id<"service_appointments">, actorId: Id<"users">): Promise<void>;
}
