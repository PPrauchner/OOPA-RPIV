import {
  wrapDatabaseReader as wrapDatabaseReaderWithRules,
  wrapDatabaseWriter as wrapDatabaseWriterWithRules,
  type Rules,
} from "convex-helpers/server/rowLevelSecurity";

import type { DataModel } from "../_generated/dataModel";
import type { Id } from "../_generated/dataModel";
import type { GenericDatabaseReader, GenericDatabaseWriter } from "convex/server";

/**
 * O contexto que as regras abaixo enxergam. So a ONG resolvida importa aqui —
 * quem resolve o usuario e o vinculo e `convex/lib/orgFunctions.ts`, antes de
 * envolver o `db`.
 */
type OrgRuleCtx = {
  organizationId: Id<"organizations">;
};

/**
 * A mesma regra vale para toda tabela de dominio: o documento só é visível,
 * gravável ou inserível dentro da própria ONG. Uma função só, reaproveitada —
 * não 22 fechamentos identicos. Funciona para qualquer tabela cujo documento
 * tenha `organization_id`, por contravariancia de parametro de funcao.
 */
const organizationScopedRule = {
  read: (ctx: OrgRuleCtx, doc: { organization_id: Id<"organizations"> }) =>
    Promise.resolve(doc.organization_id === ctx.organizationId),
  modify: (ctx: OrgRuleCtx, doc: { organization_id: Id<"organizations"> }) =>
    Promise.resolve(doc.organization_id === ctx.organizationId),
  insert: (ctx: OrgRuleCtx, doc: { organization_id: Id<"organizations"> }) =>
    Promise.resolve(doc.organization_id === ctx.organizationId),
};

/**
 * Toda tabela de dominio (todo lugar que usa `organizationField` no schema)
 * precisa estar aqui, com uma excecao: `memberships`. `organizations` tem
 * regra propria, por `_id` em vez de `organization_id` — e a raiz do tenant,
 * nao um documento dentro dele. Pelo builder, a ONG **so le a si mesma**, e
 * nao altera nem cria ONG nenhuma. `situacao` e `slug` sao campos controlados
 * pela plataforma: uma `orgMutation` com patch descuidado nao pode suspender
 * ou reativar a propria ONG, nem trocar o slug. Toda escrita em
 * `organizations` passa pelo console da plataforma (convex/platform.ts), que
 * roda fora de `orgMutation`. O que a ONG edita de si mesma mora em
 * `organization_settings` (issue #72).
 *
 * De fora, de proposito (mesmo comentario do schema): `users` (a conta e
 * global), `password_reset_tokens` (segue a conta) e `ocr_logs` (telemetria
 * tecnica). Essas tres continuam sem regra aqui — sem entrada, a politica
 * padrao ("allow") deixa o `db` embrulhado se comportar como o `db` cru para
 * elas, e o acesso continua sendo o que `convex/users.ts` já decide.
 *
 * `memberships` fica de fora pelo mesmo motivo, por um caminho diferente: e
 * a tabela que **liga** uma conta a varias ONGs, entao codigo legitimo
 * precisa ler os vinculos de uma conta **atraves** de organizacoes — e o que
 * `listActiveMemberships`/`listUserMemberships` (convex/lib/memberships.ts)
 * fazem para a resolucao da ONG ativa e para o seletor de ONG
 * (`listEligibleMemberships`), que precisam de todos os vinculos efetivos da
 * conta. Uma regra que escopasse `memberships` pela ONG do ator faria qualquer
 * leitura dessas, feita de dentro de uma funcao de ONG, enxergar so os vinculos
 * daquela ONG e responder, errado, que a pessoa nao pertence a outra. O
 * isolamento de `memberships` continua garantido do jeito que ja era: toda
 * consulta usa um indice que comeca em `organization_id` ou em `user_id`
 * explicito, nunca um `_id` de vinculo vindo direto do cliente.
 */
const ORG_RULES: Rules<OrgRuleCtx, DataModel> = {
  organizations: {
    read: (ctx, doc) => Promise.resolve(doc._id === ctx.organizationId),
    modify: () => Promise.resolve(false),
    insert: () => Promise.resolve(false),
  },
  user_invites: organizationScopedRule,
  permission_templates: organizationScopedRule,
  dogs: organizationScopedRule,
  dog_photos: organizationScopedRule,
  people: organizationScopedRule,
  bairros: organizationScopedRule,
  occurrence_types: organizationScopedRule,
  occurrences: organizationScopedRule,
  occurrence_photos: organizationScopedRule,
  private_files: organizationScopedRule,
  person_dog_history: organizationScopedRule,
  notifications: organizationScopedRule,
  audit_logs: organizationScopedRule,
  public_reports: organizationScopedRule,
  rescue_requests: organizationScopedRule,
  castration_requests: organizationScopedRule,
  organization_settings: organizationScopedRule,
  services: organizationScopedRule,
  supplies: organizationScopedRule,
  service_appointments: organizationScopedRule,
  medical_records: organizationScopedRule,
  adoption_followups: organizationScopedRule,
};

/**
 * `db.get` de outra ONG volta `null` — nunca lança. É o que garante que a
 * recusa por isolamento seja indistinguivel de "nao existe": todo handler que
 * já faz `if (!doc) throw notFound(...)` (o padrão de todo arquivo de
 * dominio) trata as duas situações do mesmo jeito, com o mesmo erro.
 * `db.query(...)` filtra documentos de outra ONG da mesma forma, mesmo sem
 * `.withIndex("by_organization...")` — defesa em profundidade, não substitui
 * o indice certo (que continua necessario por desempenho).
 */
export function wrapOrgDatabaseReader(
  organizationId: Id<"organizations">,
  db: GenericDatabaseReader<DataModel>,
): GenericDatabaseReader<DataModel> {
  return wrapDatabaseReaderWithRules({ organizationId }, db, ORG_RULES);
}

/**
 * `db.patch`/`db.replace`/`db.delete` fazem um `get` interno primeiro (regra
 * de leitura) antes de checar a regra de escrita — por isso, escrever num id
 * de outra ONG também aparenta "não existe" na prática, mesmo sem um handler
 * fazer o `get` explicito antes. `db.insert` recusa se o documento inserido
 * não carregar a `organization_id` certa.
 */
export function wrapOrgDatabaseWriter(
  organizationId: Id<"organizations">,
  db: GenericDatabaseWriter<DataModel>,
): GenericDatabaseWriter<DataModel> {
  return wrapDatabaseWriterWithRules({ organizationId }, db, ORG_RULES);
}
