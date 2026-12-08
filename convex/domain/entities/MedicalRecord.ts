import type { Id } from "../../_generated/dataModel";
import type { VitalSigns } from "../valueObjects/VitalSigns";

export type MedicalRecordProps = {
  id?: Id<"medical_records">;
  dogId: Id<"dogs">;
  appointmentId?: Id<"service_appointments">;
  dataAtendimento: number;
  tipo: string;
  veterinarioUserId: Id<"users">;
  anamnese?: string;
  diagnostico?: string;
  procedimentos?: string;
  medicamentos?: string;
  sinaisVitais?: VitalSigns;
  anexos?: Id<"_storage">[];
};

export class MedicalRecord {
  public readonly id?: Id<"medical_records">;
  public readonly dogId: Id<"dogs">;
  public readonly appointmentId?: Id<"service_appointments">;
  public readonly dataAtendimento: number;
  public readonly tipo: string;
  public readonly veterinarioUserId: Id<"users">;
  public readonly anamnese?: string;
  public readonly diagnostico?: string;
  public readonly procedimentos?: string;
  public readonly medicamentos?: string;
  public readonly sinaisVitais?: VitalSigns;
  public readonly anexos: Id<"_storage">[];

  public constructor(props: MedicalRecordProps) {
    this.id = props.id;
    this.dogId = props.dogId;
    this.appointmentId = props.appointmentId;
    this.dataAtendimento = props.dataAtendimento;
    this.tipo = props.tipo;
    this.veterinarioUserId = props.veterinarioUserId;
    this.anamnese = props.anamnese;
    this.diagnostico = props.diagnostico;
    this.procedimentos = props.procedimentos;
    this.medicamentos = props.medicamentos;
    this.sinaisVitais = props.sinaisVitais;
    this.anexos = props.anexos ?? [];
  }
}
