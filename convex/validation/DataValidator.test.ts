import { describe, expect, it } from "vitest";

import { chain, DataValidator } from "./DataValidator";

/** Elo falso: registra que rodou e falha se mandado. */
class FakeDataValidator extends DataValidator<string[]> {
  private readonly name: string;
  private readonly fails: boolean;

  constructor(
    name: string,
    fails = false,
  ) {
    super();
    this.name = name;
    this.fails = fails;
  }

  protected check(log: string[]): void {
    log.push(this.name);
    if (this.fails) {
      throw new Error(`${this.name} falhou`);
    }
  }
}

describe("DataValidator (Cadeia de Responsabilidade)", () => {
  it("executa os elos na ordem montada", async () => {
    const log: string[] = [];
    await chain(
      new FakeDataValidator("presença"),
      new FakeDataValidator("formato"),
      new FakeDataValidator("banco"),
    ).validate(log);
    expect(log).toEqual(["presença", "formato", "banco"]);
  });

  it("para no primeiro elo que falha: os seguintes não rodam", async () => {
    const log: string[] = [];
    await expect(
      chain(
        new FakeDataValidator("presença"),
        new FakeDataValidator("formato", true),
        new FakeDataValidator("banco"),
      ).validate(log),
    ).rejects.toThrow("formato falhou");
    expect(log).toEqual(["presença", "formato"]);
  });

  it("setNext devolve o próximo, para encadear a montagem", async () => {
    const log: string[] = [];
    const first = new FakeDataValidator("a");
    const second = new FakeDataValidator("b");
    expect(first.setNext(second)).toBe(second);
    second.setNext(new FakeDataValidator("c"));
    await first.validate(log);
    expect(log).toEqual(["a", "b", "c"]);
  });
});
