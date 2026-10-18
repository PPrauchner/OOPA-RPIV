import { expect, test } from "@playwright/test";

import { E2E_ORGANIZATIONS } from "../convex/e2eAccount";

/**
 * A troca de ONG ativa (#24) vista pelo navegador: a lista de animais tem que
 * passar a mostrar só a ONG escolhida, sem sobrar nada da anterior em tela.
 *
 * A ONG ativa é estado da conta, no servidor — não da aba. Por isso a spec
 * não supõe por onde começa: lê a ONG ativa no seletor e troca para a outra.
 */
test("trocar de ONG ativa não deixa dado da anterior em tela", async ({ page }) => {
  await page.goto("/dogs");

  const switcher = page.getByRole("combobox", { name: "Organização ativa" });
  await expect(switcher).toBeVisible();
  const activeName = await switcher.locator("option:checked").textContent();
  const [from, to] =
    activeName === E2E_ORGANIZATIONS[0].nome
      ? E2E_ORGANIZATIONS
      : [E2E_ORGANIZATIONS[1], E2E_ORGANIZATIONS[0]];

  await expect(page.getByText(from.dogName)).toBeVisible();
  await expect(page.getByText(to.dogName)).toHaveCount(0);

  await switcher.selectOption({ label: to.nome });

  await expect(switcher.locator("option:checked")).toHaveText(to.nome);
  await expect(page.getByText(from.dogName)).toHaveCount(0);

  // A troca leva ao início; volta à lista pelo atalho do próprio início, sem
  // recarregar: um `goto` limparia o estado local à força e esconderia
  // justamente o resíduo que a spec procura.
  await page.getByRole("main").getByRole("link", { name: /^Animais Lista completa/ }).click();
  await expect(page).toHaveURL(/\/dogs$/);
  await expect(page.getByText(to.dogName)).toBeVisible();
  await expect(page.getByText(from.dogName)).toHaveCount(0);
});
