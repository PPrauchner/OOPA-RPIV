import { expect, test } from "vitest";

import { Phone } from "./phone";

test.each([
  ["(11) 98888-0001", "11988880001", "(11) 98888-0001"],
  ["(11) 8888-0001", "1188880001", "(11) 8888-0001"],
])("Phone normaliza, formata e compara %s", (raw, value, formatted) => {
  const phone = Phone.create(raw);

  expect(phone.value).toBe(value);
  expect(phone.formatted()).toBe(formatted);
  expect(phone.equals(Phone.create(value))).toBe(true);
  expect(phone.equals(Phone.create("11977770002"))).toBe(false);
  expect(Object.isFrozen(phone)).toBe(true);
});

test("Phone valida telefones de 10 e 11 dígitos", () => {
  expect(Phone.validate("1188880001")).toBeNull();
  expect(Phone.validate("11988880001")).toBeNull();
});

test("Phone rejeita formato inválido com a mensagem de formato", () => {
  const raw = "123";
  const message = "Telefone deve ter 10 ou 11 dígitos.";

  expect(Phone.validate(raw)).toBe(message);
  expect(() => Phone.create(raw)).toThrow(
    expect.objectContaining({
      data: { code: "VALIDATION_ERROR", message },
      message,
    }),
  );
});
