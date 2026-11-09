import { expect, test } from "vitest";

import { DataValidator } from "./dataValidator";

class RecordingValidator extends DataValidator<number> {
  constructor(
    private readonly name: string,
    private readonly calls: string[],
    private readonly error?: Error,
  ) {
    super();
  }

  protected validateCurrent(input: number): Promise<void> {
    this.calls.push(`${this.name}:${input}`);
    if (this.error) {
      return Promise.reject(this.error);
    }
    return Promise.resolve();
  }
}

test("executa os elos na ordem encadeada e setNext devolve o próximo elo", async () => {
  const calls: string[] = [];
  const first = new RecordingValidator("primeiro", calls);
  const second = new RecordingValidator("segundo", calls);
  const third = new RecordingValidator("terceiro", calls);

  const next = first.setNext(second);
  expect(next).toBe(second);
  next.setNext(third);

  await first.validate(7);

  expect(calls).toEqual(["primeiro:7", "segundo:7", "terceiro:7"]);
});

test("interrompe a cadeia no primeiro elo que falha", async () => {
  const calls: string[] = [];
  const firstError = new Error("falha no primeiro elo");
  const first = new RecordingValidator("primeiro", calls, firstError);
  first.setNext(new RecordingValidator("segundo", calls));

  await expect(first.validate(7)).rejects.toBe(firstError);
  expect(calls).toEqual(["primeiro:7"]);
});

test("uma cadeia sem falhas termina sem erro", async () => {
  const calls: string[] = [];
  const first = new RecordingValidator("primeiro", calls);
  first.setNext(new RecordingValidator("segundo", calls));

  await expect(first.validate(7)).resolves.toBeUndefined();
  expect(calls).toEqual(["primeiro:7", "segundo:7"]);
});
