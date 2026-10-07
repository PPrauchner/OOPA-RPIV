import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { expect, test as setup } from "@playwright/test";

import { E2E_ACCOUNT_EMAIL } from "../convex/e2eAccount";
import { TWO_ORGANIZATIONS_STATE } from "./authState";

/**
 * Roda uma vez por execução, antes de qualquer spec autenticada: devolve a
 * base ao estado conhecido (`e2eSeed:reset`) e entra pela tela de login uma
 * única vez. As specs herdam a sessão do arquivo de estado, sem repetir o
 * login.
 *
 * O reset vai para o deployment de `.env.local` — o mesmo para onde o build
 * do `webServer` aponta o frontend. Esse deployment precisa ter as funções
 * atuais (`npx convex dev`), as variáveis do Convex Auth (`JWT_PRIVATE_KEY`,
 * `JWKS`, `SITE_URL`) e `E2E_SEED_ENABLED=true` — a trava que impede o reset
 * de rodar em produção (ver `convex/e2eSeed.ts`). A senha é sorteada aqui e
 * não sai desta execução.
 */
setup("semeia a base e entra com a conta de duas ONGs", async ({ page }) => {
  const password = `e2e-${randomUUID()}`;
  resetE2eState(password);

  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_ACCOUNT_EMAIL);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByRole("combobox", { name: "Organização ativa" })).toBeVisible({
    timeout: 15_000,
  });
  await page.context().storageState({ path: TWO_ORGANIZATIONS_STATE });
});

function resetE2eState(password: string) {
  // O binário do CLI chamado direto pelo Node, sem shell: o JSON do argumento
  // chega intacto também no Windows, onde o `cmd` reescreveria as aspas.
  // O pacote não exporta o caminho do binário; o Playwright roda na raiz do
  // repositório, então o `node_modules` local é o de referência.
  const convexCli = resolve("node_modules", "convex", "bin", "main.js");
  const result = spawnSync(
    process.execPath,
    [convexCli, "run", "e2eSeed:reset", JSON.stringify({ password })],
    { encoding: "utf8", timeout: 90_000 },
  );

  // O código de saída não serve de prova: no Windows o Node às vezes aborta
  // no encerramento (assert do libuv) depois de a função já ter respondido.
  // O que prova o reset é o retorno da função na saída.
  if (!result.stdout?.includes(E2E_ACCOUNT_EMAIL)) {
    throw new Error(
      `e2eSeed:reset falhou.\n${result.error?.message ?? ""}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`,
    );
  }
}
