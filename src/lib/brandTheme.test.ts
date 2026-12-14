import { describe, expect, test } from "vitest";

import { brandThemeOverrides } from "@/lib/brandTheme";
import { contrastRatio, parseOklch } from "@/lib/oklch";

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

describe("superficie da casca", () => {
  const SUPERFICIE = ["--sidebar", "--sidebar-accent", "--sidebar-border"];
  const matiz = (token: string) => parseOklch(token).h;

  test("a cor de superficie pinta a casca com o seu matiz", () => {
    const overrides = brandThemeOverrides("#a8651f", "#1f5ca8");

    for (const token of SUPERFICIE) {
      expect(matiz(overrides[token] ?? "")).toBeGreaterThan(200);
      expect(matiz(overrides[token] ?? "")).toBeLessThan(300);
    }
  });

  test("sem cor de superficie, a casca segue o matiz da marca", () => {
    const overrides = brandThemeOverrides("#1f5ca8", null);

    for (const token of SUPERFICIE) {
      expect(matiz(overrides[token] ?? "")).toBeCloseTo(
        matiz(overrides["--primary"] ?? ""),
        0,
      );
    }
  });

  test("superficie sem matiz deixa a casca neutra, mesmo com marca colorida", () => {
    const overrides = brandThemeOverrides("#1f5ca8", "#808080");

    for (const token of SUPERFICIE) {
      expect(parseOklch(overrides[token] ?? "").c).toBe(0);
    }
  });

  test("so a cor de superficie, sem marca, pinta so a casca", () => {
    const overrides = brandThemeOverrides(null, "#2f7d3a");

    expect(Object.keys(overrides).sort()).toEqual([...SUPERFICIE].sort());
  });

  test("sem nenhuma das duas, a casca fica no tema padrao", () => {
    expect(brandThemeOverrides(null, null)).toEqual({});
    expect(brandThemeOverrides("#808080", undefined)).toEqual({});
  });

  test("cor de superficie mal formada cai na marca", () => {
    expect(brandThemeOverrides("#1f5ca8", "azul")["--sidebar"]).toBe(
      brandThemeOverrides("#1f5ca8", null)["--sidebar"],
    );
  });

  test("papel quente e cor de dado nunca entram", () => {
    const overrides = brandThemeOverrides("#1f5ca8", "#2f7d3a");

    for (const token of Object.keys(overrides)) {
      expect(token).not.toMatch(/^--(background|card|chart|severity|destructive)/);
    }
  });

  test("o matiz do padrao reproduz a superficie do padrao", () => {
    // Caramelo: a casca do padrao tem matiz 50 e croma 0.028.
    const overrides = brandThemeOverrides(null, hexDoMatiz(50));

    expect(parseOklch(overrides["--sidebar"] ?? "").l).toBe(0.275);
  });
});

describe("contraste sobre a superficie da casca", () => {
  // Os pares como estao em `:root` (src/index.css).
  const PADRAO = {
    "--sidebar": "oklch(0.275 0.028 50)",
    "--sidebar-accent": "oklch(0.33 0.03 52)",
    "--sidebar-foreground": "oklch(0.88 0.022 78)",
    "--sidebar-accent-foreground": "oklch(0.96 0.012 84)",
    "--sidebar-primary": "oklch(0.72 0.115 68)",
  };
  const MINIMO = {
    texto: contrastRatio(PADRAO["--sidebar-foreground"], PADRAO["--sidebar"]),
    destaque: contrastRatio(PADRAO["--sidebar-primary"], PADRAO["--sidebar"]),
    acento: contrastRatio(
      PADRAO["--sidebar-accent-foreground"],
      PADRAO["--sidebar-accent"],
    ),
  };

  const MATIZES_DE_SUPERFICIE = Array.from({ length: 360 }, (_, h) => hexDoMatiz(h));
  const MARCAS = [null, ...Array.from({ length: 12 }, (_, i) => hexDoMatiz(i * 30))];

  test("nenhum par de superficie e marca fica abaixo do contraste do padrao", () => {
    for (const marca of MARCAS) {
      for (const superficie of [...MATIZES_DE_SUPERFICIE, "#808080"]) {
        const overrides = brandThemeOverrides(marca, superficie);
        const sidebar = overrides["--sidebar"] ?? PADRAO["--sidebar"];
        const accent = overrides["--sidebar-accent"] ?? PADRAO["--sidebar-accent"];
        const primary = overrides["--sidebar-primary"] ?? PADRAO["--sidebar-primary"];

        expect(
          contrastRatio(PADRAO["--sidebar-foreground"], sidebar),
        ).toBeGreaterThanOrEqual(MINIMO.texto);
        expect(contrastRatio(primary, sidebar)).toBeGreaterThanOrEqual(MINIMO.destaque);
        expect(
          contrastRatio(PADRAO["--sidebar-accent-foreground"], accent),
        ).toBeGreaterThanOrEqual(MINIMO.acento);
      }
    }
  });
});

/** Um hex saturado com o matiz OKLCH pedido, para varrer o circulo inteiro. */
function hexDoMatiz(matiz: number): string {
  const channel = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value)) * 255)
      .toString(16)
      .padStart(2, "0");
  // OKLCH -> sRGB linear -> sRGB, com L e C moderados para caber na gama.
  const radianos = (matiz * Math.PI) / 180;
  const a = 0.1 * Math.cos(radianos);
  const b = 0.1 * Math.sin(radianos);
  const l = (0.6 + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (0.6 - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (0.6 - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const gamma = (c: number) =>
    c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return `#${linear.map((c) => channel(gamma(c))).join("")}`;
}
