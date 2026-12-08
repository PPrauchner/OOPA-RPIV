import type { Id } from "../../_generated/dataModel";
import { conflict, validationError } from "../../errors";
import type { AppointmentItem } from "../valueObjects/AppointmentItem";
import { Money } from "../valueObjects/Money";
import type { MedicalRecord } from "./MedicalRecord";

export type AppointmentStatus = "agendado" | "realizado" | "cancelado";

export type ServiceAppointmentProps = {
  id?: Id<"service_appointments">;
  dogId: Id<"dogs">;
  solicitanteId?: Id<"people">;
  veterinarioUserId: Id<"users">;
  tipoAtendimento: string;
  dataAtendimento: number;
  historico: string;
  servicos: AppointmentItem[];
  insumos: AppointmentItem[];
  descontoValor?: number;
  status?: AppointmentStatus;
  prontuario?: MedicalRecord;
};

export class ServiceAppointment {
  public readonly id?: Id<"service_appointments">;
  public readonly dogId: Id<"dogs">;
  public readonly solicitanteId?: Id<"people">;
  public readonly veterinarioUserId: Id<"users">;
  public readonly tipoAtendimento: string;
  public readonly dataAtendimento: number;
  public readonly historico: string;
  public readonly servicos: AppointmentItem[];
  public readonly insumos: AppointmentItem[];
  public readonly descontoValor: Money;
  private _status: AppointmentStatus;
  private _prontuario?: MedicalRecord;

  public constructor(props: ServiceAppointmentProps) {
    if (!props.historico.trim()) throw validationError("O histórico do atendimento é obrigatório.");
    this.id = props.id;
    this.dogId = props.dogId;
    this.solicitanteId = props.solicitanteId;
    this.veterinarioUserId = props.veterinarioUserId;
    this.tipoAtendimento = props.tipoAtendimento;
    this.dataAtendimento = props.dataAtendimento;
    this.historico = props.historico;
    this.servicos = props.servicos;
    this.insumos = props.insumos;
    this.descontoValor = Money.create(props.descontoValor ?? 0);
    this._status = props.status ?? "agendado";
    this._prontuario = props.prontuario;
  }

  public get status(): AppointmentStatus { return this._status; }
  public get prontuario(): MedicalRecord | undefined { return this._prontuario; }

  public total(): Money {
    const subtotal = [...this.servicos, ...this.insumos].reduce(
      (sum, item) => sum.add(item.subtotal()),
      Money.create(0),
    );
    if (this.descontoValor.value > subtotal.value) {
      throw validationError("O desconto não pode ser maior que o subtotal.");
    }
    return subtotal.subtract(this.descontoValor);
  }

  public complete(prontuario?: MedicalRecord): void {
    if (this._status === "cancelado") {
      throw conflict("Um atendimento cancelado não pode ser concluído.");
    }
    this._status = "realizado";
    if (prontuario) this._prontuario = prontuario;
  }

  public cancel(): void {
    if (this._status === "realizado") {
      throw conflict("Um atendimento realizado não pode ser cancelado.");
    }
    this._status = "cancelado";
  }
}
