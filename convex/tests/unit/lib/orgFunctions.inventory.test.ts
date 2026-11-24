/// <reference types="vite/client" />
import { expect, test } from "vitest";

/**
 * Issue #72: o cabeçalho de `convex/lib/orgFunctions.ts` é o único inventário
 * do que roda fora do isolamento — o `eslint-disable` fica no import, um por
 * arquivo, não por função. Ele já mentiu nas duas direções (listava o que tinha
 * migrado, omitia `me`). Este teste lê o código e trava as duas.
 *
 * Se falhar porque você migrou uma função para `orgQuery`/`orgMutation`: tire
 * da lista abaixo e do cabeçalho. Se falhar porque criou uma exceção nova:
 * acrescente aqui **e** no cabeçalho, com o motivo.
 */
const EXCECOES_DECLARADAS: Record<string, string[]> = {
  "users.ts": [
    "me",
    "activeOrganization",
    "myOrganizations",
    "setActiveOrganization",
    "getInvitePreview",
    "requestPasswordReset",
    "getResetPreview",
  ],
  "publicReports.ts": ["createUploadUrl", "create", "portalStatus", "publicBrand"],
  "bairros.ts": ["listPublicOptions"],
  "platform.ts": [
    "listOrganizations",
    "createOrganization",
    "suspendOrganization",
    "reactivateOrganization",
  ],
  "devSeeds.ts": ["seedDev"],
};

// O Vite normaliza as chaves em relação a este arquivo: `convex/x.ts` vira
// "../x.ts" e `convex/lib/x.ts` vira "./x.ts".
const fontes = import.meta.glob<string>(
  [
    "../../../*.ts",
    "../../../lib/*.ts",
    "!../../../*.test.ts",
    "!../../../lib/*.test.ts",
  ],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

const CONSTRUTOR_PURO = /export const (\w+) = (?:query|mutation)\(/g;

function relativoAConvex(caminho: string): string {
  return caminho.slice("../../../".length);
}

function excecoesNoCodigo(): Record<string, string[]> {
  const encontradas: Record<string, string[]> = {};
  for (const [caminho, fonte] of Object.entries(fontes)) {
    const nomes = [...fonte.matchAll(CONSTRUTOR_PURO)].flatMap((match) =>
      match[1] ? [match[1]] : [],
    );
    if (nomes.length > 0) {
      encontradas[relativoAConvex(caminho)] = nomes;
    }
  }
  return encontradas;
}

function ordenado(mapa: Record<string, string[]>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(mapa)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([arquivo, nomes]) => [arquivo, [...nomes].sort()]),
  );
}

test("o código não tem query/mutation puro fora das exceções declaradas", () => {
  expect(ordenado(excecoesNoCodigo())).toEqual(ordenado(EXCECOES_DECLARADAS));
});

test("toda exceção declarada aparece no cabeçalho de orgFunctions.ts", () => {
  const cabecalho = fontes["../../../lib/orgFunctions.ts"] ?? "";
  expect(cabecalho).not.toBe("");

  const ausentes = Object.values(EXCECOES_DECLARADAS)
    .flat()
    .filter((nome) => !cabecalho.includes(`\`${nome}\``));
  expect(ausentes).toEqual([]);
});
