import type { Id } from "../_generated/dataModel";
import type {
  DatabaseReader,
  DatabaseWriter,
  MutationCtx,
  QueryCtx,
} from "../_generated/server";
import { PublicReport } from "../domain/entities/PublicReport";
import type { PublicReportWriter } from "../domain/repositories/PublicReportWriter";

/**
 * «repository» Denúncia pública, só para a conversão em ocorrência (R6).
 * Recebe o `db` do controller (ADR 0001).
 */
export class PublicReportRepository implements PublicReportWriter {
  private readonly db: DatabaseReader | DatabaseWriter;
  private readonly organizationId: Id<"organizations">;

  constructor(
    db: DatabaseReader | DatabaseWriter,
    organizationId: Id<"organizations">,
  ) {
    this.db = db;
    this.organizationId = organizationId;
  }

  public static fromContext(
    context: Pick<QueryCtx | MutationCtx, "db">,
    organizationId: Id<"organizations">,
  ): PublicReportRepository {
    return new PublicReportRepository(context.db, organizationId);
  }

  async findById(id: Id<"public_reports">): Promise<PublicReport | null> {
    const document = await this.db.get("public_reports", id);
    return document?.organization_id === this.organizationId
      ? PublicReport.fromDocument(document)
      : null;
  }

  /** Grava só o resultado da conversão: o relato do denunciante não muda. */
  async update(report: PublicReport): Promise<void> {
    if (!report.id) {
      throw new Error("PublicReportRepository recebeu uma denúncia que nunca foi gravada.");
    }
    if (!("patch" in this.db)) {
      throw new Error("PublicReportRepository aberto só para leitura: quem chamou é uma query.");
    }
    await this.db.patch("public_reports", report.id, {
      status: report.status,
      occurrence_id_gerada: report.occurrenceIdGerada,
    });
  }
}
