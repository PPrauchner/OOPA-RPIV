/**
 * O builder central do isolamento (ADR 0001). Todo arquivo de dominio troca
 * `query`/`mutation` do Convex por `orgQuery`/`orgMutation` daqui — a regra de
 * ESLint (`eslint.config.js`) falha se um arquivo de `convex/` importar
 * `query`/`mutation` puros fora das exceções abaixo.
 *
 * O que cada um resolve, antes do handler rodar:
 * 1. autentica a conta (`getCurrentUser`), que ja resolve a **ONG ativa** da
 *    sessao (issue #17) — vinculo pendente, vinculo desativado e ONG suspensa
 *    nunca chegam aqui;
 * 2. exige que exista uma (`requireMembership`/`requireOrganization`) — sem
 *    ONG ativa nao ha sessao de trabalho, e a requisicao e negada;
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
 * - **Autenticação** (`convex/users.ts`): `me` responde "estou logado?" e não
 *   pode lançar para quem ainda não tem vínculo; `getInvitePreview`,
 *   `requestPasswordReset` e `getResetPreview` resolvem por token, antes de a
 *   conta entrar; e a tríade da ONG ativa — `activeOrganization` (responde
 *   **qual** ONG está ativa), `myOrganizations` (lista as candidatas) e
 *   `setActiveOrganization` (escolhe entre elas). As três são anteriores a uma
 *   ONG resolvida: usar o builder nelas seria circular.
 * - **Portal público** (`convex/publicReports.ts`, `convex/bairros.ts`): o
 *   formulário de denúncia em `/o/{slug}/denuncia` não exige login —
 *   `createUploadUrl`, `create`, `portalStatus`, `publicBrand` e
 *   `listPublicOptions` resolvem a ONG pelo slug da rota
 *   (`resolvePublicOrganization`, ver `convex/lib/organizations.ts`),
 *   não por um vínculo autenticado.
 * - **Console da plataforma** (`convex/platform.ts`): `listOrganizations`,
 *   `createOrganization`, `suspendOrganization` e `reactivateOrganization`,
 *   operados pelo administrador da plataforma, que não tem vínculo de domínio
 *   (issues #26 e #29). Cada uma exige `requirePlatformAdmin`.
 * - **Seed de desenvolvimento** (`convex/devSeeds.ts`): `seedDev` cria a ONG e
 *   os bairros de teste manual no navegador, antes de existir conta ou vínculo.
 */
import { customCtx, customMutation, customQuery } from "convex-helpers/server/customFunctions";
import type { CustomCtx } from "convex-helpers/server/customFunctions";

import { getCurrentUser, requireMembership, requireOrganization } from "./auth";
import { wrapOrgDatabaseReader, wrapOrgDatabaseWriter } from "./rowLevelSecurity";
import { mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";

async function resolveOrgContext(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUser(ctx);

  // A ONG ativa ja veio resolvida da autenticacao (`resolveActiveMembership`,
  // issue #17): vinculo pendente, vinculo desativado e ONG suspensa nunca
  // chegam aqui. Este ponto so exige que exista uma.
  const membership = requireMembership(user);
  const organization = requireOrganization(user);

  return {
    user,
    membership,
    organization,
    organizationId: membership.organization_id,
  };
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
