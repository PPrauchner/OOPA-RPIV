import type { Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";

export type SupplyProps = {
  id?: Id<"supplies">;
  nome: string;
  descricao?: string;
  categoria: string;
  unidadeMedida?: string;
  valorPadrao: number;
  ativo?: boolean;
};

export class Supply {
  public readonly id?: Id<"supplies">;
  public readonly nome: string;
  public readonly descricao?: string;
  public readonly categoria: string;
  public readonly unidadeMedida?: string;
  public readonly valorPadrao: number;
  private _ativo: boolean;

  public constructor(props: SupplyProps) {
    if (!props.nome.trim()) throw validationError("Nome do insumo obrigatório.");
    if (!Number.isFinite(props.valorPadrao) || props.valorPadrao < 0) {
      throw validationError("Valor padrão deve ser um número maior ou igual a zero.");
    }
    this.id = props.id;
    this.nome = props.nome.trim().replace(/\s+/g, " ");
    this.descricao = props.descricao?.trim() || undefined;
    this.categoria = props.categoria;
    this.unidadeMedida = props.unidadeMedida?.trim() || undefined;
    this.valorPadrao = props.valorPadrao;
    this._ativo = props.ativo ?? true;
  }

  public get ativo(): boolean { return this._ativo; }
  public activate(): void { this._ativo = true; }
  public deactivate(): void { this._ativo = false; }
}
