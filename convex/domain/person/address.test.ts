import { expect, test } from "vitest";

import { Address } from "./address";

test("Address normaliza campos opcionais, formata e compara", () => {
  const address = Address.create({
    logradouro: " Rua das Flores ",
    numero: " 10 ",
    complemento: " Apto 2 ",
    cep: "01001-000",
  });

  expect(address.value).toMatchObject({
    logradouro: "Rua das Flores",
    numero: "10",
    complemento: "Apto 2",
    cep: { value: "01001000" },
  });
  expect(address.formatted()).toBe("Rua das Flores, 10, Apto 2, 01001-000");
  expect(
    address.equals(
      Address.create({
        logradouro: "Rua das Flores",
        numero: "10",
        complemento: "Apto 2",
        cep: "01001000",
      }),
    ),
  ).toBe(true);
  expect(address.equals(Address.create({ logradouro: "Rua diferente" }))).toBe(false);
  expect(Object.isFrozen(address)).toBe(true);
  expect(Object.isFrozen(address.value)).toBe(true);
});

test("Address permite todos os campos opcionais vazios", () => {
  expect(Address.create({}).formatted()).toBe("");
  expect(
    Address.create({ logradouro: "  ", numero: "", complemento: " " }).value,
  ).toEqual({});
  expect(Address.validate({})).toBeNull();
});

test("Address rejeita CEP inválido com a mensagem de formato", () => {
  const raw = { logradouro: "Rua das Flores", cep: "123" };
  const message = "CEP deve ter 8 dígitos.";

  expect(Address.validate(raw)).toBe(message);
  expect(() => Address.create(raw)).toThrow(
    expect.objectContaining({
      data: { code: "VALIDATION_ERROR", message },
      message,
    }),
  );
});
