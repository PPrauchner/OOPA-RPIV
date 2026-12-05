/** Texto opcional digitado: sem espaços nas pontas, e vazio vira `undefined`. */
export function optionalText(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}
