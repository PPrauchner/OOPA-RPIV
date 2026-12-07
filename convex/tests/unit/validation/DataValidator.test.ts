import { describe, expect, it } from "vitest";

import { validationError } from "../../../errors";
import { DataValidator } from "../../../domain/validation/DataValidator";

type TestPayload = {
  executionLog: string[];
  shouldFailAtStep?: number;
};

class StepDataValidator extends DataValidator<TestPayload> {
  constructor(
    private readonly stepNumber: number,
    private readonly stepName: string,
  ) {
    super();
  }

  protected handle(data: TestPayload): void {
    data.executionLog.push(this.stepName);
    if (data.shouldFailAtStep === this.stepNumber) {
      throw validationError(`Falha no elo ${this.stepName}`);
    }
  }
}

describe("DataValidator (Cadeia de Responsabilidade)", () => {
  it("permite encadear chamadas com setNext retornando o próximo elo", () => {
    const step1 = new StepDataValidator(1, "passo-1");
    const step2 = new StepDataValidator(2, "passo-2");
    const step3 = new StepDataValidator(3, "passo-3");

    const returned2 = step1.setNext(step2);
    const returned3 = returned2.setNext(step3);

    expect(returned2).toBe(step2);
    expect(returned3).toBe(step3);
  });

  it("executa todos os elos na ordem montada quando nenhum falha", async () => {
    const step1 = new StepDataValidator(1, "passo-1");
    const step2 = new StepDataValidator(2, "passo-2");
    const step3 = new StepDataValidator(3, "passo-3");

    step1.setNext(step2).setNext(step3);

    const payload: TestPayload = { executionLog: [] };
    await step1.validate(payload);

    expect(payload.executionLog).toEqual(["passo-1", "passo-2", "passo-3"]);
  });

  it("interrompe a execução no primeiro elo que falha e não executa os seguintes", async () => {
    const step1 = new StepDataValidator(1, "passo-1");
    const step2 = new StepDataValidator(2, "passo-2");
    const step3 = new StepDataValidator(3, "passo-3");

    step1.setNext(step2).setNext(step3);

    const payload: TestPayload = {
      executionLog: [],
      shouldFailAtStep: 2,
    };

    await expect(step1.validate(payload)).rejects.toThrow("Falha no elo passo-2");
    expect(payload.executionLog).toEqual(["passo-1", "passo-2"]);
    expect(payload.executionLog).not.toContain("passo-3");
  });

  it("funciona normalmente quando há apenas um único elo na cadeia", async () => {
    const singleStep = new StepDataValidator(1, "unico");
    const payload: TestPayload = { executionLog: [] };

    await singleStep.validate(payload);

    expect(payload.executionLog).toEqual(["unico"]);
  });
});
