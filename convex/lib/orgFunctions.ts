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
 * 2. exige que exista uma (`requireSessionOrg`) — sem ONG ativa nao ha sessao
 *    de trabalho, e a requisicao e negada;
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
 * Este é o inventário do que roda fora de `orgQuery`/`orgMutation`, em
 * `query`/`mutation` puros do Convex. Cada import tem um
 * `eslint-disable-next-line no-restricted-imports` no próprio arquivo, com o
 * motivo. O teste `convex/lib/orgFunctions.inventory.test.ts` lê os arquivos e
 * falha se esta lista e o código divergirem (issue #72).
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
 *
 * ## Builders internos e actions
 *
 * `internalQuery`/`internalMutation` também carregam o `ctx.db` cru, e a mesma
 * regra de ESLint os alcança. Os que existem hoje são cross-ONG por desenho ou
 * recebem a ONG explícita de quem os chama, e cada arquivo declara o motivo no
 * import: cron (`adoptionFollowups.runDaily`), provisionamento
 * (`seeds.provisionOrganization`/`runInitialSeeds`/`syncBairros`), bootstrap
 * de desenvolvimento (`bootstrap.ts`), auditoria vinda de actions
 * (`audit.recordAuditInternal`), OCR (`ocrInternals.ts`), convite, reset e a
 * migração de contas legadas (`users.ts`) e a autorização da leitura de nota
 * fiscal (`appointments.authorizeNotaFiscalParse`).
 *
 * `action`/`internalAction` ficam fora da regra: não têm `ctx.db` e só chegam
 * ao banco por `runQuery`/`runMutation`, que passam pelos builders acima.
 *
 * ## Por que `ctx.organization`
 *
 * O documento da ONG ativa não custa leitura extra aqui: `getCurrentUser` já o
 * carrega em `resolveActiveMembership`, porque precisa dele para descartar ONG
 * suspensa. Expô-lo no contexto é repassar o que já está em memória. O
 * consumidor previsto é a marca por ONG (#31/#33); até lá, ninguém paga nada
 * por ele estar disponível.
 */
import { customCtx, customMutation, customQuery } from "convex-helpers/server/customFunctions";
import type { CustomCtx } from "convex-helpers/server/customFunctions";

import { getCurrentUser, requireSessionOrg } from "./auth";
import { wrapOrgDatabaseReader, wrapOrgDatabaseWriter } from "./rowLevelSecurity";
import { mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";

async function resolveOrgContext(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUser(ctx);

  // A ONG ativa ja veio resolvida da autenticacao (`resolveActiveMembership`,
  // issue #17): vinculo pendente, vinculo desativado e ONG suspensa nunca
  // chegam aqui. Este ponto so exige que exista uma — uma checagem, porque o
  // par anda junto no tipo.
  const { membership, organization } = requireSessionOrg(user);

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
