import type { DogStatus, Severity } from "@/lib/domain-colors";
import {
  DOG_STATUS_LABELS,
  SEVERITY_LABELS,
} from "@/lib/domain-colors";
import {
  Cep,
  Cnpj,
  Cpf,
  Microchip,
  Phone,
  Rg,
} from "../../convex/domain/valueObjects";

export function formatMicrochip(value: string): string {
  if (!value) return "";
  try {
    return Microchip.create(value).formatted();
  } catch {
    return value;
  }
}

export function formatCpf(value: string): string {
  if (!value) return "";
  try {
    return Cpf.create(value).formatted();
  } catch {
    return value;
  }
}

export function formatPhone(value: string): string {
  if (!value) return "";
  try {
    return Phone.create(value).formatted();
  } catch {
    return value;
  }
}

export function formatCep(value: string): string {
  if (!value) return "";
  try {
    return Cep.create(value).formatted();
  } catch {
    return value;
  }
}

export function formatCnpj(value: string): string {
  if (!value) return "";
  try {
    return Cnpj.create(value).formatted();
  } catch {
    return value;
  }
}

export function formatRg(value: string): string {
  if (!value) return "";
  try {
    return Rg.create(value).formatted();
  } catch {
    return value;
  }
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function formatSeverity(severity: Severity): string {
  return SEVERITY_LABELS[severity];
}

export function formatDogStatus(status: DogStatus): string {
  return DOG_STATUS_LABELS[status];
}
