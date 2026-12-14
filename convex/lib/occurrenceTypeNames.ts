/**
 * Nomes de tipo de ocorrência que o backend procura pelo nome para disparar um
 * fluxo: retificação, adoção, devolução, troca de tutor, histórico pessoa ↔
 * animal, acompanhamento pós-adoção e conversão de denúncia externa.
 *
 * Renomear um desses tipos quebraria o fluxo da ONG, e dar um desses nomes a
 * outro tipo faria ele assumir o fluxo. Por isso o backend recusa as duas
 * coisas, e a tela usa o mesmo conjunto para travar os campos.
 *
 * Módulo sem dependências de propósito: o frontend importa daqui.
 */
export const RECTIFICATION_TYPE_NAME = "Correção/Retificação";

export const RESERVED_OCCURRENCE_TYPE_NAMES: ReadonlySet<string> = new Set([
  RECTIFICATION_TYPE_NAME,
  "Adoção",
  "Devolução a ONG",
  "Transferência de Tutor",
  "Abandono Suspeito",
  "Óbito",
  // `HISTORY_AFFECTING_TYPE_NAMES` (lib/occurrences.ts) usa "Obito", sem
  // acento, enquanto o seed e o histórico usam "Óbito". Os dois ficam
  // reservados até essa divergência ser resolvida.
  "Obito",
  "Fuga Confirmada",
  "Visita de acompanhamento",
  "Denúncia Externa",
]);

const RESERVED_LOWERCASE = new Set(
  [...RESERVED_OCCURRENCE_TYPE_NAMES].map((nome) => nome.toLowerCase()),
);

/** Compara sem diferenciar maiúsculas, como a checagem de nome duplicado. */
export function isReservedOccurrenceTypeName(nome: string): boolean {
  return RESERVED_LOWERCASE.has(nome.trim().toLowerCase());
}
