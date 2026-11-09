import { contrastRatio, formatOklch, parseOklch, type Oklch } from "@/lib/oklch";

/**
 * A cor de marca da ONG entra no tema como **matiz**, nunca como paleta: de
 * cada token de marca preservamos a luminosidade e a croma do tema padrao
 * ("Caramelo", `src/index.css`) e trocamos so o angulo de matiz. E o que
 * mantem os contrastes que o uso em campo, sob sol, exige — uma ONG nao
 * consegue configurar um tema ilegivel.
 *
 * Entram os tokens de destaque e a superficie escura da casca (barra lateral e
 * card escuro da tela inicial), que sem isso ficaria no marrom caramelo ao lado
 * do destaque da ONG. Papel quente (`--background`, `--card`) e cor de dado
 * (`--chart-*`, severidade) seguem o tema padrao: o vermelho de uma ocorrencia
 * grave nao e assunto de marca.
 */

/** L e C de cada token de marca, como estao em `:root` de `src/index.css`. */
const BRAND_TOKENS = {
  "--primary": [0.56, 0.118],
  "--ring": [0.62, 0.11],
  "--sidebar-primary": [0.72, 0.115],
  "--sidebar-ring": [0.72, 0.115],
} as const satisfies Record<string, readonly [number, number]>;

/** Os tokens da casca como estao em `:root` de `src/index.css`. */
const SHELL_DEFAULTS = {
  "--sidebar": "oklch(0.275 0.028 50)",
  "--sidebar-accent": "oklch(0.33 0.03 52)",
  "--sidebar-border": "oklch(0.34 0.028 52)",
  "--sidebar-foreground": "oklch(0.88 0.022 78)",
  "--sidebar-accent-foreground": "oklch(0.96 0.012 84)",
  "--sidebar-primary": "oklch(0.72 0.115 68)",
} as const;

type ShellToken = keyof typeof SHELL_DEFAULTS;

/** Cada superficie e o que aparece sobre ela. A borda nao carrega texto. */
const SURFACES: ReadonlyArray<readonly [ShellToken, readonly ShellToken[]]> = [
  ["--sidebar", ["--sidebar-foreground", "--sidebar-primary"]],
  ["--sidebar-accent", ["--sidebar-accent-foreground"]],
  ["--sidebar-border", []],
];

/** Abaixo disso a cor e cinza: nao ha matiz de onde derivar tema. */
const MIN_CHROMA = 0.01;

const LIGHTNESS_STEP = 0.001;

export type BrandThemeOverrides = Record<string, string>;

/** Matiz em graus, ou superficie sem matiz algum. */
type SurfaceHue = number | "neutral";

/**
 * Os overrides de token para a marca da ONG. Cor de marca ausente, mal
 * formada ou acinzentada nao pinta o destaque — a ONG fica no tema padrao,
 * que e o estado de quem ainda nao personalizou nada.
 *
 * A casca usa o matiz da cor de superficie; sem ela, o da cor de marca. Uma
 * cor de superficie cinza e escolha, nao ausencia: deixa a casca neutra.
 */
export function brandThemeOverrides(
  corMarca: string | null | undefined,
  corSuperficie?: string | null,
): BrandThemeOverrides {
  const hue = brandHue(corMarca);
  const overrides: BrandThemeOverrides = {};
  if (hue !== null) {
    for (const [token, [lightness, chroma]] of Object.entries(BRAND_TOKENS)) {
      overrides[token] = `oklch(${lightness} ${chroma} ${hue})`;
    }
  }

  const surface = parseHex(corSuperficie)
    ? (brandHue(corSuperficie) ?? "neutral")
    : hue;
  if (surface === null) {
    return overrides;
  }
  return { ...overrides, ...surfaceOverrides(surface, overrides) };
}

/**
 * Trocar o matiz mantendo L e C nao preserva o contraste: a mesma luminosidade
 * OKLCH rende luminancia WCAG diferente em cada matiz. A superficie escurece
 * ate o contraste com o que esta sobre ela voltar ao do padrao — escurecer so
 * afasta de tudo que e claro, entao uma direcao basta.
 *
 * Se alguma superficie nao chega la nem no preto, a casca inteira fica no
 * padrao: as outras ja giraram, e misturar daria uma casca sem garantia.
 */
function surfaceOverrides(
  hue: SurfaceHue,
  accents: BrandThemeOverrides,
): BrandThemeOverrides {
  const overrides: BrandThemeOverrides = {};
  for (const [token, partners] of SURFACES) {
    const color = legibleSurface(token, partners, hue, accents);
    if (!color) {
      return {};
    }
    overrides[token] = color;
  }
  return overrides;
}

function legibleSurface(
  token: ShellToken,
  partners: readonly ShellToken[],
  hue: SurfaceHue,
  accents: BrandThemeOverrides,
): string | null {
  const original = parseOklch(SHELL_DEFAULTS[token]);
  const targets = partners.map((partner) => ({
    value: accents[partner] ?? SHELL_DEFAULTS[partner],
    minimum: contrastRatio(SHELL_DEFAULTS[partner], SHELL_DEFAULTS[token]),
  }));
  const isLegible = (candidate: Oklch) =>
    targets.every(
      (target) => contrastRatio(target.value, formatOklch(candidate)) >= target.minimum,
    );

  let color: Oklch =
    hue === "neutral" ? { l: original.l, c: 0, h: 0 } : { ...original, h: hue };
  while (!isLegible(color)) {
    if (color.l <= 0) {
      return null;
    }
    color = { ...color, l: Math.max(0, Number((color.l - LIGHTNESS_STEP).toFixed(3))) };
  }
  return formatOklch(color);
}

/** O matiz OKLCH da cor, em graus, ou `null` quando ela nao tem matiz util. */
function brandHue(corMarca: string | null | undefined): number | null {
  const rgb = parseHex(corMarca);
  if (!rgb) {
    return null;
  }

  const [a, b] = oklabAxes(rgb);
  const chroma = Math.sqrt(a * a + b * b);
  if (chroma < MIN_CHROMA) {
    return null;
  }

  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return Number(((hue + 360) % 360).toFixed(1));
}

function parseHex(value: string | null | undefined): [number, number, number] | null {
  if (!value || !/^#[0-9a-f]{6}$/i.test(value.trim())) {
    return null;
  }

  const digits = value.trim().slice(1);
  return [0, 2, 4].map(
    (start) => Number.parseInt(digits.slice(start, start + 2), 16) / 255,
  ) as [number, number, number];
}

/** Os eixos a e b do OKLab, que e onde o matiz mora. Conversao de Bjorn Ottosson. */
function oklabAxes([red, green, blue]: [number, number, number]): [number, number] {
  const r = toLinear(red);
  const g = toLinear(green);
  const b = toLinear(blue);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function toLinear(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);
}
