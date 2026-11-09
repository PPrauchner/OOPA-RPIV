export type PersonDomainErrorCode = "VALIDATION_ERROR" | "CONFLICT" | "NOT_FOUND";

type PersonDomainErrorData = {
  code: PersonDomainErrorCode;
  message: string;
};

export class PersonDomainError extends Error {
  readonly data: PersonDomainErrorData;

  constructor(code: PersonDomainErrorCode, message: string) {
    super(message);
    this.name = "PersonDomainError";
    this.data = Object.freeze({ code, message });
    Object.freeze(this);
  }
}

export function validationError(message: string): PersonDomainError {
  return new PersonDomainError("VALIDATION_ERROR", message);
}

export function conflict(message: string): PersonDomainError {
  return new PersonDomainError("CONFLICT", message);
}

export function notFound(resource: string): PersonDomainError {
  return new PersonDomainError("NOT_FOUND", `${resource} não encontrado.`);
}
