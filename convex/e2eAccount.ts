/**
 * O estado conhecido que o seed do Playwright (`e2eSeed.ts`, issue #74)
 * entrega. Fica num módulo só de constantes porque as specs em `e2e/` também
 * o importam — e não devem arrastar o código de servidor do Convex para o
 * processo do Playwright.
 */
export const E2E_ACCOUNT_EMAIL = "duas-ongs@e2e.local";

/**
 * A ordem importa: a primeira é a ONG ativa ao entrar, porque a resolução sem
 * escolha cai no vínculo mais antigo. Cada ONG tem um cão de nome único — é o
 * marcador que a spec procura para saber de qual ONG é o dado em tela.
 */
export const E2E_ORGANIZATIONS = [
  { slug: "e2e-alfa", nome: "ONG E2E Alfa", dogName: "Marcador Alfa" },
  { slug: "e2e-beta", nome: "ONG E2E Beta", dogName: "Marcador Beta" },
] as const;
