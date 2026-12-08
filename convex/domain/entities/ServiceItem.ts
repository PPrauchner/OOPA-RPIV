import type { Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

export type ServiceItemProps = {
  id?: Id<"services">;
  nome: string;
  descricao?: string;
  categoria: string;
  valorPadrao: number;
  ativo?: boolean;
};

export class ServiceItem {
  public readonly id?: Id<"services">;
  public readonly nome: string;
  public readonly descricao?: string;
  public readonly categoria: string;
  public readonly valorPadrao: number;
  private _ativo: boolean;

  public constructor(props: ServiceItemProps) {
    if (!props.nome.trim()) throw validationError("Nome do serviço obrigatório.");
    if (!Number.isFinite(props.valorPadrao) || props.valorPadrao < 0) {
      throw validationError("Valor padrão deve ser um número maior ou igual a zero.");
    }
    this.id = props.id;
    this.nome = props.nome.trim().replace(/\s+/g, " ");
    this.descricao = props.descricao?.trim() || undefined;
    this.categoria = props.categoria;
    this.valorPadrao = props.valorPadrao;
    this._ativo = props.ativo ?? true;
  }

  public get ativo(): boolean { return this._ativo; }
  public activate(): void { this._ativo = true; }
  public deactivate(): void { this._ativo = false; }
}
