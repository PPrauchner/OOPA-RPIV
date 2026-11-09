import { expect, test } from "vitest";

import { Cep } from "./cep";

test("Cep normaliza, valida, formata e compara", () => {
  const cep = Cep.create("01001-000");

  expect(cep.value).toBe("01001000");
  expect(cep.formatted()).toBe("01001-000");
  expect(cep.equals(Cep.create("01001000"))).toBe(true);
  expect(cep.equals(Cep.create("20040002"))).toBe(false);
  expect(Object.isFrozen(cep)).toBe(true);
});

test("Cep rejeita formato inválido com a mensagem de formato", () => {
  const raw = "123";
  const message = "CEP deve ter 8 dígitos.";

  expect(Cep.validate(raw)).toBe(message);
  expect(() => Cep.create(raw)).toThrow(
    expect.objectContaining({
      data: { code: "VALIDATION_ERROR", message },
      message,
    }),
  );
});
