import type { PublicReport } from "../entities/PublicReport";

/**
 * Escrita da denúncia na conversão em ocorrência. Não há regra de contexto, por
 * isso a cadeia aqui tem um elo só: o `PublicReportRepository`.
 */
export interface PublicReportWriter {
  update(report: PublicReport): Promise<void>;
}
