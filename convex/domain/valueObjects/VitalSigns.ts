import { validationError } from "../../errors";

export class VitalSigns {
  public readonly pesoKg?: number;
  public readonly temperaturaC?: number;

  public constructor(pesoKg?: number, temperaturaC?: number) {
    this.pesoKg = pesoKg;
    this.temperaturaC = temperaturaC;
    if (pesoKg !== undefined && (!Number.isFinite(pesoKg) || pesoKg <= 0)) {
      throw validationError("O peso deve ser maior que zero.");
    }
    if (
      temperaturaC !== undefined &&
      (!Number.isFinite(temperaturaC) || temperaturaC <= 0)
    ) {
      throw validationError("A temperatura deve ser maior que zero.");
    }
  }
}
