import { ConvexError } from "convex/values";
import { expect, test } from "vitest";

import { PersonDomainError } from "./domain/person/errors";
import { throwPersonDomainError } from "./errors";

test.each([
  ["VALIDATION_ERROR", "CPF inválido."],
  ["CONFLICT", "Já existe uma pessoa com este CPF."],
  ["NOT_FOUND", "Bairro não encontrado."],
] as const)("adapta erro de domínio %s sem alterar o payload", (code, message) => {
  let thrown: unknown;
  try {
    throwPersonDomainError(new PersonDomainError(code, message));
  } catch (error) {
    thrown = error;
  }

  expect(thrown).toBeInstanceOf(ConvexError);
  if (!(thrown instanceof ConvexError)) {
    throw new Error("O erro de domínio não foi adaptado para ConvexError.");
  }
  expect(thrown.data).toEqual({ code, message });
});

test("repropaga erros alheios ao domínio sem mascará-los", () => {
  const error = new Error("falha inesperada");

  expect(() => throwPersonDomainError(error)).toThrow(error);
});
