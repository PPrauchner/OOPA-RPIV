import { expect, test } from "vitest";

import { Email } from "./email";

test("Email normaliza, valida, formata e compara", () => {
  const email = Email.create(" admin@ong.local ");

  expect(email.value).toBe("admin@ong.local");
  expect(email.formatted()).toBe("admin@ong.local");
  expect(email.equals(Email.create("admin@ong.local"))).toBe(true);
  expect(email.equals(Email.create("outro@ong.local"))).toBe(false);
  expect(Object.isFrozen(email)).toBe(true);
});

test("Email rejeita formato inválido com a mensagem de formato", () => {
  const raw = "invalido";
  const message = "Email inválido.";

  expect(Email.validate(raw)).toBe(message);
  expect(() => Email.create(raw)).toThrow(
    expect.objectContaining({
      data: { code: "VALIDATION_ERROR", message },
      message,
    }),
  );
});
