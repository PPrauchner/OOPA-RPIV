export const VALIDATION_MESSAGES = {
  microchip: "Microchip deve ter exatamente 15 dígitos numéricos.",
  cpf: "CPF inválido.",
  cnpj: "CNPJ inválido.",
  rg: "RG deve ter entre 5 e 9 caracteres.",
  phone: "Telefone deve ter 10 ou 11 dígitos.",
  email: "Email inválido.",
  cep: "CEP deve ter 8 dígitos.",
  slug: "Slug inválido: use de 3 a 40 caracteres com letras minúsculas, números e hífen.",
  required: "Campo obrigatório.",
} as const;

export function validateMicrochip(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 15) {
    return VALIDATION_MESSAGES.microchip;
  }
  return null;
}

export function validateCpf(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) {
    return VALIDATION_MESSAGES.cpf;
  }

  const calculateDigit = (slice: string, factor: number) => {
    let total = 0;
    for (const char of slice) {
      total += Number(char) * factor--;
    }
    const remainder = (total * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  const firstDigit = calculateDigit(digits.slice(0, 9), 10);
  const secondDigit = calculateDigit(digits.slice(0, 10), 11);
  if (firstDigit !== Number(digits[9]) || secondDigit !== Number(digits[10])) {
    return VALIDATION_MESSAGES.cpf;
  }

  return null;
}

export function validateCnpj(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) {
    return VALIDATION_MESSAGES.cnpj;
  }

  const calculateDigit = (slice: string, weights: number[]) => {
    let total = 0;
    for (let i = 0; i < slice.length; i++) {
      total += Number(slice[i]) * weights[i];
    }
    const remainder = total % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  const firstDigit = calculateDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const secondDigit = calculateDigit(
    digits.slice(0, 13),
    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  );
  if (firstDigit !== Number(digits[12]) || secondDigit !== Number(digits[13])) {
    return VALIDATION_MESSAGES.cnpj;
  }

  return null;
}

/** Normaliza o RG para dígitos e um eventual verificador "X" final. */
export function normalizeRg(value: string): string {
  return value.toUpperCase().replace(/[^0-9X]/g, "");
}

export function validateRg(value: string): string | null {
  const cleaned = normalizeRg(value);
  if (cleaned.length < 5 || cleaned.length > 9) {
    return VALIDATION_MESSAGES.rg;
  }
  return null;
}

export function validatePhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 11) {
    return VALIDATION_MESSAGES.phone;
  }
  return null;
}

export function validateEmail(value: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    return VALIDATION_MESSAGES.email;
  }
  return null;
}

export function validateCep(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 8) {
    return VALIDATION_MESSAGES.cep;
  }
  return null;
}

export function validateRequired(value: string): string | null {
  if (!value.trim()) {
    return VALIDATION_MESSAGES.required;
  }
  return null;
}

export function validateSlug(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return VALIDATION_MESSAGES.required;
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(normalized)) {
    return VALIDATION_MESSAGES.slug;
  }
  return null;
}
