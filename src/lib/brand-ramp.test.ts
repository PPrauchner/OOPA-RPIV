import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  brandHueFromHex,
  CARAMELO_THEME,
  DEFAULT_BRAND_HUE,
  deriveBrandRamp,
  type BaseTheme,
  type BrandRamp,
} from "@/lib/brand-ramp";
import { contrastRatio, isInSrgbGamut, parseOklch } from "@/lib/oklch";

/** Os tokens de um bloco (`:root` ou `.dark`) de `src/index.css`. */
function themeTokens(selector: ":root" | ".dark"): Record<string, string> {
  const css = readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, token, value]) => [
      token,
      value.trim(),
    ]),
  );
}

describe("deriveBrandRamp", () => {
  it("o matiz caramelo padrao devolve exatamente os tokens atuais do tema", () => {
    const ramp = deriveBrandRamp(DEFAULT_BRAND_HUE);
    const light = themeTokens(":root");
    const dark = themeTokens(".dark");

    for (const [token, value] of Object.entries(ramp.light)) {
      expect(value, `${token}`).toBe(light[token]);
    }
    for (const [token, value] of Object.entries(ramp.dark)) {
      expect(value, `${token}`).toBe(dark[token]);
    }
  });
});

/**
 * Os pares de token que aparecem um sobre o outro na interface: texto sobre
 * botao, link sobre papel, anel de foco sobre fundo, item ativo na barra lateral.
 */
const CONTRAST_PAIRS = [
  ["--primary-foreground", "--primary"],
  ["--primary", "--background"],
  ["--primary", "--card"],
  ["--ring", "--background"],
  ["--accent-foreground", "--accent"],
  ["--foreground", "--accent"],
  ["--sidebar-primary-foreground", "--sidebar-primary"],
  ["--sidebar-primary", "--sidebar"],
  ["--sidebar-ring", "--sidebar"],
] as const;

const THEMES = [
  ["light", ":root"],
  ["dark", ".dark"],
] as const;

/** Cada par medido no tema derivado, ao lado do que o tema padrao alcanca. */
function contrastsOf(ramp: BrandRamp) {
  return THEMES.flatMap(([theme, selector]) => {
    const current = themeTokens(selector);
    const derived: Record<string, string> = { ...current, ...ramp[theme] };
    return CONTRAST_PAIRS.map(([foreground, background]) => ({
      label: `${theme} ${foreground} sobre ${background}`,
      derived: contrastRatio(derived[foreground], derived[background]),
      baseline: contrastRatio(current[foreground], current[background]),
    }));
  });
}

describe("contraste preservado", () => {
  it("nenhum matiz de 0 a 359,5 deixa um par abaixo do contraste do tema atual", { timeout: 30_000 }, () => {
    for (let hue = 0; hue < 360; hue += 0.5) {
      for (const { label, derived, baseline } of contrastsOf(deriveBrandRamp(hue))) {
        expect(derived, `matiz ${hue}: ${label}`).toBeGreaterThanOrEqual(baseline);
      }
    }
  });
});

describe("quando nenhuma luminosidade devolve o contraste", () => {
  /**
   * O `--primary` fica espremido entre texto quase branco e fundos quase
   * pretos com exatamente o contraste que tem: fora do matiz base, clarear
   * perde contraste com o texto e escurecer perde com o fundo.
   */
  const squeezed: BaseTheme = {
    ...CARAMELO_THEME,
    light: {
      ...CARAMELO_THEME.light,
      "--primary": parseOklch("oklch(0.6 0.12 60)"),
      "--primary-foreground": parseOklch("oklch(0.99 0 0)"),
      "--background": parseOklch("oklch(0.05 0 0)"),
      "--card": parseOklch("oklch(0.05 0 0)"),
    },
  };

  it("volta a rampa inteira para o tema base, nos dois temas", () => {
    const ramp = deriveBrandRamp(260, squeezed);

    expect(ramp.light["--primary"]).toBe("oklch(0.6 0.12 60)");
    expect(ramp.light["--accent"]).toBe(themeTokens(":root")["--accent"]);
    for (const [token, value] of Object.entries(ramp.dark)) {
      expect(value, `${token}`).toBe(themeTokens(".dark")[token]);
    }
  });
});

describe("brandHueFromHex", () => {
  it("le o matiz da cor de marca guardada em hex", () => {
    expect(brandHueFromHex("#1f5ca8")).toBeGreaterThan(230);
    expect(brandHueFromHex("#1f5ca8")).toBeLessThan(270);
  });

  it("cor acinzentada, ausente ou mal formada nao tem matiz de marca", () => {
    for (const semMatiz of [
      "#808080",
      "#ffffff",
      "#000000",
      null,
      undefined,
      "",
      "azul",
      "#12345",
    ]) {
      expect(brandHueFromHex(semMatiz), `${String(semMatiz)}`).toBeNull();
    }
  });
});

describe("casos extremos de cor de marca continuam legiveis", () => {
  it.each([
    ["muito clara", "#fff4c2"],
    ["muito escura", "#1a1033"],
    ["muito saturada (magenta puro)", "#ff00ff"],
    ["muito saturada (verde puro)", "#00ff00"],
    ["muito saturada (amarelo puro)", "#ffff00"],
    ["muito saturada (azul puro)", "#0000ff"],
  ])("%s %s", (_, hex) => {
    const hue = brandHueFromHex(hex);
    expect(hue).not.toBeNull();
    for (const { label, derived, baseline } of contrastsOf(deriveBrandRamp(hue ?? 0))) {
      expect(derived, `${label}`).toBeGreaterThanOrEqual(baseline);
    }
  });
});

describe("so tokens semanticos no resultado", () => {
  it("toda cor e um token oklch do tema, dentro do sRGB, sem preto nem branco puros", () => {
    const light = themeTokens(":root");
    const dark = themeTokens(".dark");
    for (let hue = 0; hue < 360; hue += 15) {
      const ramp = deriveBrandRamp(hue);
      for (const [theme, current] of [
        [ramp.light, light],
        [ramp.dark, dark],
      ] as const) {
        for (const [token, value] of Object.entries(theme)) {
          expect(current, `${token} existe em src/index.css`).toHaveProperty(token);
          const color = parseOklch(value);
          expect(isInSrgbGamut(color), `${token} ${value}`).toBe(true);
          expect(color.l, `${token} ${value}`).toBeGreaterThan(0);
          expect(color.l, `${token} ${value}`).toBeLessThan(1);
        }
      }
    }
  });
});

/**
 * Amostra para a revisao visual: caramelo padrao e os casos ruins. Para ver,
 * abra `__snapshots__/brand-ramp.test.ts.snap`; os valores colam direto num
 * `style` de `:root` no devtools.
 */
describe("amostra para revisao visual", () => {
  it.each([
    ["caramelo padrao", null],
    ["azul #1f5ca8", "#1f5ca8"],
    ["muito clara, creme #fff4c2", "#fff4c2"],
    ["muito escura, berinjela #1a1033", "#1a1033"],
    ["muito saturada, magenta #ff00ff", "#ff00ff"],
    ["muito saturada, verde #00ff00", "#00ff00"],
    ["muito saturada, amarelo #ffff00", "#ffff00"],
  ])("%s", (_, hex) => {
    const hue = hex === null ? DEFAULT_BRAND_HUE : brandHueFromHex(hex);
    expect({ hue, ...deriveBrandRamp(hue ?? DEFAULT_BRAND_HUE) }).toMatchSnapshot();
  });
});
