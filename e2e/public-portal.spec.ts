import { expect, test } from "@playwright/test";

test("portal publico abre com a estrutura da marca e canal de denuncias", async ({ page }) => {
  await page.goto("/o/oopa/denuncia");

  // Cabecalho com o canal de denuncias da ONG do slug
  const brandLink = page.getByRole("link", { name: /canal de denúncias/i });
  await expect(brandLink).toBeVisible();
  await expect(brandLink).toHaveAttribute("href", "/o/oopa/denuncia");

  // Formulario de denuncia do portal publico
  await expect(
    page.getByRole("heading", { name: /denúncia de maus-tratos ou abandono/i }),
  ).toBeVisible();
});
