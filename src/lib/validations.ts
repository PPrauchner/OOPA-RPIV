export const VALIDATION_MESSAGES = {
  required: "Campo obrigatório.",
} as const;

export function validateRequired(value: string): string | null {
  if (!value.trim()) {
    return VALIDATION_MESSAGES.required;
  }
  return null;
}
