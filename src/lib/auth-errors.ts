import type { FieldError } from "../../convex/errors";

type ErrorPayload = {
  message?: string;
  code?: string;
  errors?: FieldError[];
};

/**
 * Catálogo imutável (Singleton sem estado) de mensagens amigáveis por código de
 * erro de domínio. Não depende de requisição e pode ser compartilhado com segurança.
 */
const ERROR_CODE_MESSAGES: Readonly<Record<string, string>> = Object.freeze({
  NOME_OBRIGATORIO: "Informe o nome da organização (mínimo de 2 caracteres).",
  CIDADE_OBRIGATORIA: "Informe a cidade da organização.",
  SLUG_INVALIDO:
    "Use de 3 a 40 caracteres com letras minúsculas, números e hífen (sem hífen nas pontas).",
  SLUG_DUPLICADO: "Este identificador público (slug) já está em uso por outra organização.",
  CNPJ_OBRIGATORIO: "Informe o CNPJ da organização.",
  CNPJ_INVALIDO: "CNPJ inválido. Confira os 14 dígitos informados.",
  CNPJ_DUPLICADO: "Este CNPJ já está cadastrado em outra organização.",
  TELEFONE_INVALIDO: "Informe um telefone válido com DDD (10 ou 11 dígitos).",
  EMAIL_INVALIDO: "Informe um endereço de e-mail válido.",
  RAZAO_SOCIAL_OBRIGATORIA: "Informe a razão social da organização.",
  COR_MARCA_INVALIDA: "Cor de marca inválida. Use um código hexadecimal como #a8651f.",
  COR_SUPERFICIE_INVALIDA:
    "Cor da barra lateral inválida. Use um código hexadecimal como #1f5ca8.",
  CEP_INVALIDO: "CEP inválido. Informe os 8 dígitos numéricos.",
  BAIRRO_INATIVO: "O bairro selecionado está inativo ou não existe.",
  PERSISTENCE_ERROR:
    "Não foi possível salvar os dados no momento. Tente novamente em instantes.",
});

function extractErrorData(error: unknown): ErrorPayload | undefined {
  if (error instanceof Error) {
    return (error as Error & { data?: ErrorPayload }).data;
  }
  return undefined;
}

export function getFriendlyErrorMessage(code: string, fallbackMessage: string): string {
  return ERROR_CODE_MESSAGES[code] ?? fallbackMessage;
}

export function getFieldErrors(error: unknown): Record<string, string> {
  const data = extractErrorData(error);
  const directErrors =
    error instanceof Error && "errors" in error && Array.isArray(error.errors)
      ? (error.errors as FieldError[])
      : undefined;
  const list = data?.errors ?? directErrors;
  if (!Array.isArray(list) || list.length === 0) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const item of list) {
    if (!item?.field || result[item.field]) {
      continue;
    }
    result[item.field] = getFriendlyErrorMessage(item.code, item.message);
  }
  return result;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  const data = extractErrorData(error);
  if (data?.code === "PERSISTENCE_ERROR") {
    return getFriendlyErrorMessage(data.code, data.message ?? fallback);
  }
  if (data?.message) {
    return data.message;
  }
  if (error instanceof Error) {
    return error.message || fallback;
  }
  return fallback;
}
