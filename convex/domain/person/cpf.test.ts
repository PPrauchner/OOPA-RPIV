import { expect, test } from "vitest";

import { Cpf } from "./cpf";

test("Cpf normaliza, valida, formata e compara", () => {
  const cpf = Cpf.create("529.982.247-25");

  expect(cpf.value).toBe("52998224725");
  expect(cpf.formatted()).toBe("529.982.247-25");
  expect(cpf.equals(Cpf.create("52998224725"))).toBe(true);
  expect(cpf.equals(Cpf.create("39053344705"))).toBe(false);
  expect(Object.isFrozen(cpf)).toBe(true);
});

test.each(["111.111.111-11", "123"])("Cpf rejeita %s com a mensagem de formato", (raw) => {
  const message = "CPF inválido.";

  expect(Cpf.validate(raw)).toBe(message);
  expect(() => Cpf.create(raw)).toThrow(
    expect.objectContaining({
      data: { code: "VALIDATION_ERROR", message },
      message,
    }),
  );
});
