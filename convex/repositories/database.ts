import type { GenericDatabaseReader, GenericDatabaseWriter } from "convex/server";

import type { DataModel } from "../_generated/dataModel";

/**
 * Tipos do `db` que os repositories recebem. Vêm de `convex/server`, e não de
 * `_generated/server`, para o repository não depender do módulo que cria
 * funções Convex (regra 1 do PRD #147). São os mesmos tipos por baixo:
 * `_generated/server` só repassa `GenericDatabase*<DataModel>`.
 */
export type DbReader = GenericDatabaseReader<DataModel>;
export type DbWriter = GenericDatabaseWriter<DataModel>;

/**
 * Garante que o repository recebeu um `db` de escrita. Uma query entrega só
 * leitura; se ela tentar gravar, o erro diz qual repository foi usado errado.
 */
export function requireWriter(db: DbReader | DbWriter, repositoryName: string): DbWriter {
  if (!("insert" in db)) {
    throw new Error(`${repositoryName} aberto só para leitura: quem chamou é uma query.`);
  }
  return db;
}
