/**
 * O builder central do isolamento (ADR 0001). Todo arquivo de dominio troca
 * `query`/`mutation` do Convex por `orgQuery`/`orgMutation` daqui — a regra de
 * ESLint (`eslint.config.js`) falha se um arquivo de `convex/` importar
 * `query`/`mutation` puros fora das exceções abaixo.
 *
 * O que cada um resolve, antes do handler rodar:
 * 1. autentica a conta (`getCurrentUser`) e exige um vinculo efetivo
 *    (`requireMembership`) — sem vinculo, nao ha ONG e a requisicao e negada;
 * 2. carrega o documento de `organizations` do vinculo;
 * 3. embrulha `ctx.db` com `wrapOrgDatabaseReader`/`Writer`
 *    (`convex/lib/rowLevelSecurity.ts`): dali em diante, todo `db.get`,
 *    `db.query`, `db.insert`, `db.patch`, `db.replace` e `db.delete` do
 *    handler so alcanca documentos da ONG do ator, mesmo por `_id`.
 *
 * O modulo de permissoes (`convex/permissions.ts`) continua respondendo o que
 * o usuario pode fazer — cada handler ainda chama `requirePermission`. Este
 * arquivo resolve so o onde.
 *
 * ## Exceções declaradas (ADR 0001)
 *
 * Três categorias legitimamente ficam fora de `orgQuery`/`orgMutation` e
 * continuam em `query`/`mutation` puros do Convex — cada uma com um
 * `eslint-disable-next-line no-restricted-imports` no próprio import,
 * explicando o motivo:
 *
 * - **Autenticação** (`convex/users.ts`): fluxos por token ou anteriores a
 *   qualquer vínculo resolvido — `getInvitePreview`, `requestPasswordReset`,
 *   `getResetPreview` (a conta ainda não entrou) e `listOrganizations` (lista
 *   as ONGs do vínculo antes de uma ser escolhida — não há uma só ONG para
 *   resolver ainda).
 * - **Portal público** (`convex/publicReports.ts`, `convex/bairros.ts`): o
 *   formulário de denúncia em `/denuncia` não exige login — `createUploadUrl`,
 *   `create` e `listPublicOptions` resolvem a ONG pela única organização
 *   ativa (`resolvePublicOrganization`, ver `convex/lib/organizations.ts`),
 *   não por um vínculo autenticado.
 * - **Console da plataforma**: ainda não existe como código — é a issue #26
 *   (cadastro de ONG pelo time da plataforma, sem vínculo de domínio). Quando
 *   for implementado, o arquivo correspondente se declara aqui também.
 */
import { customCtx, customMutation, customQuery } from "convex-helpers/server/customFunctions";
import type { CustomCtx } from "convex-helpers/server/customFunctions";

import { getCurrentUser, requireMembership } from "./auth";
import { wrapOrgDatabaseReader, wrapOrgDatabaseWriter } from "./rowLevelSecurity";
import { forbidden } from "../errors";
import { mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";

async function resolveOrgContext(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUser(ctx);
  const membership = requireMembership(user);
  const organizationId = membership.organization_id;

  // A ONG do vinculo sempre existe — memberships nunca aponta pra uma
  // organizacao apagada. Se isso falhar, é dado inconsistente, nao um
  // usuario tentando algo indevido.
  const organization = await ctx.db.get("organizations", organizationId);
  if (!organization) {
    throw forbidden();
  }

  return { user, membership, organization, organizationId };
}

export const orgQuery = customQuery(
  query,
  customCtx(async (ctx) => {
    const { user, membership, organization, organizationId } = await resolveOrgContext(ctx);
    return {
      user,
      membership,
      organization,
      organizationId,
      db: wrapOrgDatabaseReader(organizationId, ctx.db),
    };
  }),
);

export const orgMutation = customMutation(
  mutation,
  customCtx(async (ctx) => {
    const { user, membership, organization, organizationId } = await resolveOrgContext(ctx);
    return {
      user,
      membership,
      organization,
      organizationId,
      db: wrapOrgDatabaseWriter(organizationId, ctx.db),
    };
  }),
);

export type OrgQueryCtx = CustomCtx<typeof orgQuery>;
export type OrgMutationCtx = CustomCtx<typeof orgMutation>;
