import { describe, expect, test } from "vitest";

import { brandThemeOverrides } from "@/lib/brandTheme";

describe("brandThemeOverrides", () => {
  test("troca o matiz dos tokens de marca pelo da cor da ONG", () => {
    const overrides = brandThemeOverrides("#1f5ca8");

    // Azul: matiz bem longe do caramelo (~60) do tema padrao.
    expect(overrides["--primary"]).toMatch(/^oklch\(0\.56 0\.118 2\d\d(\.\d+)?\)$/);
  });
});

describe("brandThemeOverrides sem matiz util", () => {
  test("ONG sem cor cadastrada fica no tema padrao", () => {
    expect(brandThemeOverrides(null)).toEqual({});
    expect(brandThemeOverrides(undefined)).toEqual({});
  });

  test("cor mal formada nao vira tema", () => {
    for (const invalida of ["vermelho", "#12345", "ab12cd", ""]) {
      expect(brandThemeOverrides(invalida)).toEqual({});
    }
  });

  test("cinza nao tem matiz de onde derivar tema", () => {
    expect(brandThemeOverrides("#808080")).toEqual({});
    expect(brandThemeOverrides("#ffffff")).toEqual({});
  });
});

describe("contraste preservado", () => {
  // O que o tema padrao usa em `:root` (src/index.css).
  const LUMINOSIDADE_E_CROMA: Record<string, string> = {
    "--primary": "0.56 0.118",
    "--ring": "0.62 0.11",
    "--sidebar-primary": "0.72 0.115",
    "--sidebar-ring": "0.72 0.115",
  };

  test.each(["#1f5ca8", "#2f7d3a", "#a8651f", "#c81e5a"])(
    "a cor %s muda so o matiz, nunca a luminosidade nem a croma",
    (cor) => {
      const overrides = brandThemeOverrides(cor);

      expect(Object.keys(overrides).sort()).toEqual(Object.keys(LUMINOSIDADE_E_CROMA).sort());
      for (const [token, luminosidadeECroma] of Object.entries(LUMINOSIDADE_E_CROMA)) {
        expect(overrides[token]).toContain(`oklch(${luminosidadeECroma} `);
      }
    },
  );

  test("cores diferentes dao matizes diferentes", () => {
    expect(brandThemeOverrides("#1f5ca8")["--primary"]).not.toBe(
      brandThemeOverrides("#2f7d3a")["--primary"],
    );
  });
});
