import { ConvexError } from "convex/values";

export const ERROR_CODES = {
  UNAUTHENTICATED: "UNAUTHENTICATED",
  USER_INACTIVE: "USER_INACTIVE",
  FORBIDDEN: "FORBIDDEN",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  PERSISTENCE_ERROR: "PERSISTENCE_ERROR",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  TOKEN_USED: "TOKEN_USED",
  UPLOAD_REJECTED: "UPLOAD_REJECTED",
  OCR_FAILED: "OCR_FAILED",
  OCR_NOT_CONFIGURED: "OCR_NOT_CONFIGURED",
  OCR_RATE_LIMITED: "OCR_RATE_LIMITED",
  OCR_UNAVAILABLE: "OCR_UNAVAILABLE",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export type FieldError = {
  field: string;
  code: string;
  message: string;
};

type DomainErrorData = {
  code: ErrorCode;
  message: string;
  errors?: FieldError[];
};

export class DomainError extends ConvexError<DomainErrorData> {
  constructor(code: ErrorCode, message: string, errors?: FieldError[]) {
    super(errors && errors.length > 0 ? { code, message, errors } : { code, message });
  }
}

export class ValidationException extends DomainError {
  public readonly errors: FieldError[];

  constructor(errors: FieldError | FieldError[]) {
    const list = Array.isArray(errors) ? errors : [errors];
    if (list.length === 0) {
      throw new Error("ValidationException deve conter ao menos um erro.");
    }
    super(ERROR_CODES.VALIDATION_ERROR, list[0].message, list);
    this.errors = list;
  }
}

export class PersistenceException extends DomainError {
  constructor(
    message = "Não foi possível salvar os dados no momento. Tente novamente em instantes.",
  ) {
    super(ERROR_CODES.PERSISTENCE_ERROR, message);
  }
}

export function collectFieldError<T>(
  errors: FieldError[],
  field: string,
  code: string,
  fn: () => T,
): T | undefined {
  try {
    return fn();
  } catch (error) {
    if (error instanceof DomainError) {
      errors.push({ field, code, message: error.data.message });
      return undefined;
    }
    throw error;
  }
}

export function forbidden(message = "Você não tem permissão para está ação.") {
  return new DomainError(ERROR_CODES.FORBIDDEN, message);
}

export function notFound(resource: string) {
  return new DomainError(ERROR_CODES.NOT_FOUND, `${resource} não encontrado.`);
}

export function conflict(message: string) {
  return new DomainError(ERROR_CODES.CONFLICT, message);
}

export function validationError(message: string) {
  return new DomainError(ERROR_CODES.VALIDATION_ERROR, message);
}

export function unauthenticated(message = "Faça login para continuar.") {
  return new DomainError(ERROR_CODES.UNAUTHENTICATED, message);
}

/**
 * `true` só para "sem sessão". Serve aos `catch` estreitos: quem trata ausência
 * de sessão como valor vazio não pode, no mesmo balde, mascarar conta
 * desativada ou qualquer outro erro de domínio.
 */
export function isUnauthenticated(error: unknown): boolean {
  return error instanceof DomainError && error.data.code === ERROR_CODES.UNAUTHENTICATED;
}

export function userInactive(message = "Sua conta está inativa.") {
  return new DomainError(ERROR_CODES.USER_INACTIVE, message);
}

export function tokenExpired(message = "Este link expirou. Solicite um novo.") {
  return new DomainError(ERROR_CODES.TOKEN_EXPIRED, message);
}

export function tokenUsed(message = "Este link já foi utilizado.") {
  return new DomainError(ERROR_CODES.TOKEN_USED, message);
}

export function uploadRejected(message: string) {
  return new DomainError(ERROR_CODES.UPLOAD_REJECTED, message);
}

export function ocrFailed(message = "Não foi possível ler o microchip na foto.") {
  return new DomainError(ERROR_CODES.OCR_FAILED, message);
}

export function ocrNotConfigured(
  message = "Leitura por foto não configurada. Informe o microchip manualmente.",
) {
  return new DomainError(ERROR_CODES.OCR_NOT_CONFIGURED, message);
}

export function ocrRateLimited(
  message = "O limite de leituras por foto foi atingido. Informe o microchip manualmente e tente novamente mais tarde.",
) {
  return new DomainError(ERROR_CODES.OCR_RATE_LIMITED, message);
}

export function ocrUnavailable(
  message = "A leitura por foto está temporariamente indisponível. Informe o microchip manualmente.",
) {
  return new DomainError(ERROR_CODES.OCR_UNAVAILABLE, message);
}
