import type { Doc, Id } from "../../_generated/dataModel";

export interface ServiceAppointmentLookup {
  findById(id: Id<"service_appointments">): Promise<Doc<"service_appointments"> | null>;
  findMedicalRecord(id: Id<"service_appointments">): Promise<Doc<"medical_records"> | null>;
}
