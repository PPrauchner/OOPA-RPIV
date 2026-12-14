import { describe, expect, it } from "vitest";

import { DomainError, ERROR_CODES, uploadRejected } from "../../errors";
import { ValidationNotification } from "./ValidationNotification";

describe("ValidationNotification", () => {
  it("não lança exceção quando nenhuma falha foi registrada", () => {
    const notification = new ValidationNotification();
    notification.addIf(false, "Erro ignorado");

    expect(notification.hasErrors()).toBe(false);
    expect(() => notification.throwIfHasErrors()).not.toThrow();
  });

  it("acumula múltiplas falhas e lança uma única DomainError reunindo todas", () => {
    const notification = new ValidationNotification();
    notification.addIf(true, "Primeira falha.");
    notification.addIf(false, "Regra válida.");
    notification.add("Segunda falha.");

    expect(notification.hasErrors()).toBe(true);
    expect(notification.messages()).toEqual(["Primeira falha.", "Segunda falha."]);

    let caught: unknown;
    try {
      notification.throwIfHasErrors();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(DomainError);
    expect((caught as DomainError).data.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect((caught as DomainError).data.message).toBe("Primeira falha. Segunda falha.");
  });

  it("preserva a exceção original quando há apenas uma falha capturada via addError", () => {
    const notification = new ValidationNotification();
    const original = uploadRejected("O arquivo deve ter no maximo 8 MB.");
    notification.addError(original);

    let caught: unknown;
    try {
      notification.throwIfHasErrors();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBe(original);
    expect((caught as DomainError).data.code).toBe(ERROR_CODES.UPLOAD_REJECTED);
  });

  it("combina erro capturado com outras falhas de validação em uma única exceção", () => {
    const notification = new ValidationNotification();
    notification.addError(uploadRejected("O arquivo deve ter no maximo 8 MB."));
    notification.add("Confirme a entrega dos documentos.");

    let caught: unknown;
    try {
      notification.throwIfHasErrors();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(DomainError);
    expect((caught as DomainError).data.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect((caught as DomainError).data.message).toBe(
      "O arquivo deve ter no maximo 8 MB. Confirme a entrega dos documentos.",
    );
  });
});
