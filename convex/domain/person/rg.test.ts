import { expect, test } from "vitest";

import { Rg } from "./rg";

test("Rg normaliza X, valida, formata e compara", () => {
  const rg = Rg.create("12.345.678-x");

  expect(rg.value).toBe("12345678X");
  expect(rg.formatted()).toBe("12.345.678-X");
  expect(rg.equals(Rg.create("12345678X"))).toBe(true);
  expect(rg.equals(Rg.create("7654321"))).toBe(false);
  expect(Object.isFrozen(rg)).toBe(true);
});

test("Rg formata sem descartar um X que a validação aceitou", () => {
  const rg = Rg.create("1X2345");

  expect(rg.value).toBe("1X2345");
  expect(rg.formatted()).toBe("1X.234.5");
});

test.each(["123", "1234567890"])("Rg rejeita %s com a mensagem de formato", (raw) => {
  const message = "RG deve ter entre 5 e 9 caracteres.";

  expect(Rg.validate(raw)).toBe(message);
  expect(() => Rg.create(raw)).toThrow(
    expect.objectContaining({
      data: { code: "VALIDATION_ERROR", message },
      message,
    }),
  );
});
