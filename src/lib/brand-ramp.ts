import {
  contrastRatio,
  formatOklch,
  hexToOklch,
  isInSrgbGamut,
  parseOklch,
  type Oklch,
} from "@/lib/oklch";

/**
 * A cor de marca da ONG e um **matiz**, nao uma paleta. Daqui sai a rampa dos
 * tokens que a marca colore, no tema claro e no escuro, com uma garantia: todo
 * par de tokens que aparece um sobre o outro tem contraste WCAG pelo menos
 * igual ao do tema padrao ("Caramelo", `src/index.css`). O uso e em campo, sob
 * sol — a personalizacao nao pode custar legibilidade.
 *
 * De cada token fica a luminosidade e a croma do tema padrao, e o matiz gira
 * junto com o da marca. Dois ajustes corrigem o que o giro estraga:
 *
 * - a croma cai ate a cor caber no sRGB (amarelo escuro, por exemplo, nao
 *   existe com a croma do caramelo);
 * - a luminosidade se afasta dos vizinhos ate o contraste voltar ao do padrao,
 *   porque a mesma luminosidade OKLCH rende luminancia WCAG diferente em cada
 *   matiz.
 *
 * Superficie (`--background`, `--card`, `--sidebar`) e cor de dado
 * (`--chart-*`, severidade) nao entram: o papel quente e o vermelho de uma
 * ocorrencia grave nao sao assunto de marca. A casca escura (`--sidebar`) tem
 * matiz proprio, a cor de superficie da ONG, derivado em `brandTheme.ts`.
 */

/** Matiz do `--primary` do tema claro padrao. */
export const DEFAULT_BRAND_HUE = 60;

export type BrandToken =
  | "--primary"
  | "--primary-foreground"
  | "--ring"
  | "--accent"
  | "--accent-foreground"
  | "--sidebar-primary"
  | "--sidebar-primary-foreground"
  | "--sidebar-ring";

/** Tokens fixos que os de marca precisam contrastar. */
type SurfaceToken = "--background" | "--card" | "--foreground" | "--sidebar";

export type ThemeToken = BrandToken | SurfaceToken;

export type BrandThemeTokens = Readonly<Record<BrandToken, string>>;

export type BrandRamp = Readonly<{ light: BrandThemeTokens; dark: BrandThemeTokens }>;

export type ThemeDefaults = Readonly<Record<ThemeToken, Oklch>>;

/** O tema de onde a rampa parte e cujos contrastes ela precisa igualar. */
export type BaseTheme = Readonly<{ light: ThemeDefaults; dark: ThemeDefaults }>;

/** Os tokens como estao em `src/index.css` — o teste confere que nao divergem. */
const LIGHT_DEFAULTS: ThemeDefaults = {
  "--primary": parseOklch("oklch(0.56 0.118 60)"),
  "--primary-foreground": parseOklch("oklch(0.985 0.012 84)"),
  "--ring": parseOklch("oklch(0.62 0.11 62)"),
  "--accent": parseOklch("oklch(0.915 0.045 78)"),
  "--accent-foreground": parseOklch("oklch(0.36 0.06 55)"),
  "--sidebar-primary": parseOklch("oklch(0.72 0.115 68)"),
  "--sidebar-primary-foreground": parseOklch("oklch(0.21 0.028 52)"),
  "--sidebar-ring": parseOklch("oklch(0.72 0.115 68)"),
  "--background": parseOklch("oklch(0.972 0.009 84)"),
  "--card": parseOklch("oklch(0.99 0.005 89)"),
  "--foreground": parseOklch("oklch(0.255 0.022 55)"),
  "--sidebar": parseOklch("oklch(0.275 0.028 50)"),
};

const DARK_DEFAULTS: ThemeDefaults = {
  "--primary": parseOklch("oklch(0.74 0.115 70)"),
  "--primary-foreground": parseOklch("oklch(0.21 0.028 52)"),
  "--ring": parseOklch("oklch(0.7 0.1 68)"),
  "--accent": parseOklch("oklch(0.34 0.045 65)"),
  "--accent-foreground": parseOklch("oklch(0.93 0.03 78)"),
  "--sidebar-primary": parseOklch("oklch(0.74 0.115 70)"),
  "--sidebar-primary-foreground": parseOklch("oklch(0.21 0.028 52)"),
  "--sidebar-ring": parseOklch("oklch(0.74 0.115 70)"),
  "--background": parseOklch("oklch(0.205 0.018 55)"),
  "--card": parseOklch("oklch(0.25 0.02 55)"),
  "--foreground": parseOklch("oklch(0.935 0.015 80)"),
  "--sidebar": parseOklch("oklch(0.17 0.015 55)"),
};

/** O tema padrao, "Caramelo". */
export const CARAMELO_THEME: BaseTheme = { light: LIGHT_DEFAULTS, dark: DARK_DEFAULTS };

/**
 * Com quem cada token de marca precisa manter contraste, na ordem em que sao
 * resolvidos: um token so e comparado com vizinhos ja resolvidos.
 */
const CONTRAST_PARTNERS: ReadonlyArray<readonly [BrandToken, readonly ThemeToken[]]> = [
  ["--primary-foreground", []],
  ["--sidebar-primary-foreground", []],
  ["--primary", ["--primary-foreground", "--background", "--card"]],
  ["--ring", ["--background"]],
  ["--accent", ["--foreground"]],
  ["--accent-foreground", ["--accent"]],
  ["--sidebar-primary", ["--sidebar-primary-foreground", "--sidebar"]],
  ["--sidebar-ring", ["--sidebar"]],
];

const LIGHTNESS_STEP = 0.001;
const CHROMA_STEP = 0.001;

/** Arredonda como o token sera escrito, para medir exatamente o que se entrega. */
const settle = (color: Oklch): Oklch => parseOklch(formatOklch(color));

const contrast = (a: Oklch, b: Oklch) => contrastRatio(formatOklch(a), formatOklch(b));

/**
 * Mesma luminosidade e matiz, a maior croma (na precisao do token) que cabe
 * no sRGB. Busca binaria: numa luminosidade e matiz fixos, o que cabe e um
 * intervalo que comeca no cinza (croma 0, sempre dentro), entao a resposta e a
 * mesma de descer passo a passo, em log(croma) passos.
 */
function fitToGamut(color: Oklch): Oklch {
  const settled = settle(color);
  if (isInSrgbGamut(settled)) {
    return settled;
  }
  const withSteps = (steps: number) => settle({ ...settled, c: steps * CHROMA_STEP });
  let inside = 0;
  let outside = Math.round(settled.c / CHROMA_STEP);
  while (outside - inside > 1) {
    const middle = Math.floor((inside + outside) / 2);
    if (isInSrgbGamut(withSteps(middle))) {
      inside = middle;
    } else {
      outside = middle;
    }
  }
  return withSteps(inside);
}

/** `null` quando nenhuma luminosidade em [0, 1] devolve o contraste do tema base. */
function resolveToken(
  token: BrandToken,
  partners: readonly ThemeToken[],
  defaults: ThemeDefaults,
  resolved: ReadonlyMap<ThemeToken, Oklch>,
  hueShift: number,
): Oklch | null {
  const original = defaults[token];
  const rotated = fitToGamut({ ...original, h: original.h + hueShift });
  if (partners.length === 0) {
    return rotated;
  }

  // Vizinhos nao mudam durante o laco: escritos uma vez so.
  const targets = partners.map((partner) => ({
    value: formatOklch(resolved.get(partner) ?? defaults[partner]),
    minimum: contrast(original, defaults[partner]),
  }));
  const partnersLightness =
    partners.reduce((sum, partner) => sum + defaults[partner].l, 0) / partners.length;
  const direction = original.l >= partnersLightness ? 1 : -1;

  const isLegible = (candidate: Oklch) => {
    const value = formatOklch(candidate);
    return targets.every(
      (target) => contrastRatio(value, target.value) >= target.minimum,
    );
  };

  let color = rotated;
  let legible = isLegible(color);
  while (!legible && color.l > 0 && color.l < 1) {
    const l = Math.min(1, Math.max(0, color.l + direction * LIGHTNESS_STEP));
    color = fitToGamut({ ...color, l, c: original.c });
    legible = isLegible(color);
  }
  return legible ? color : null;
}

/** `null` se algum token nao alcanca o contraste: o tema inteiro nao serve. */
function deriveTheme(defaults: ThemeDefaults, hue: number): BrandThemeTokens | null {
  const hueShift = hue - DEFAULT_BRAND_HUE;
  const resolved = new Map<ThemeToken, Oklch>();
  for (const [token, partners] of CONTRAST_PARTNERS) {
    const color = resolveToken(token, partners, defaults, resolved, hueShift);
    if (!color) {
      return null;
    }
    resolved.set(token, color);
  }
  return formatTheme(defaults, resolved);
}

function formatTheme(
  defaults: ThemeDefaults,
  resolved: ReadonlyMap<ThemeToken, Oklch> = new Map(),
): BrandThemeTokens {
  const write = (token: BrandToken) =>
    formatOklch(resolved.get(token) ?? defaults[token]);
  return {
    "--primary": write("--primary"),
    "--primary-foreground": write("--primary-foreground"),
    "--ring": write("--ring"),
    "--accent": write("--accent"),
    "--accent-foreground": write("--accent-foreground"),
    "--sidebar-primary": write("--sidebar-primary"),
    "--sidebar-primary-foreground": write("--sidebar-primary-foreground"),
    "--sidebar-ring": write("--sidebar-ring"),
  };
}

/**
 * A rampa de marca para um matiz OKLCH (graus). Qualquer matiz serve: o
 * resultado nunca tem contraste abaixo do tema base, e o matiz caramelo
 * devolve exatamente os tokens atuais.
 *
 * Se algum token nao alcanca o contraste do base em nenhuma luminosidade, a
 * rampa inteira volta a ser a do tema base, nos dois temas. Nao lanca erro: a
 * rampa e aplicada no carregamento do tema, e uma excecao ali derrubaria a
 * tela por causa de uma preferencia visual. E nao troca so o token que falhou:
 * os vizinhos ja giraram, e o token padrao nao tem contraste garantido contra
 * eles. A varredura dos testes mostra que, com o Caramelo, isso nao acontece.
 */
export function deriveBrandRamp(
  hue: number,
  base: BaseTheme = CARAMELO_THEME,
): BrandRamp {
  const light = deriveTheme(base.light, hue);
  const dark = deriveTheme(base.dark, hue);
  if (!light || !dark) {
    return { light: formatTheme(base.light), dark: formatTheme(base.dark) };
  }
  return { light, dark };
}

/** Abaixo disso a cor e cinza: nao ha matiz de onde derivar a rampa. */
const MIN_BRAND_CHROMA = 0.01;

/**
 * O matiz OKLCH da cor de marca (`#rrggbb`, como `organization_settings`
 * guarda). So o matiz importa: cor clara, escura ou saturada demais nao passa
 * disso para o tema. Cinza, ausente ou mal formada devolve `null` — a ONG fica
 * no tema padrao.
 */
export function brandHueFromHex(hex: string | null | undefined): number | null {
  const color = hex ? hexToOklch(hex) : null;
  if (!color || color.c < MIN_BRAND_CHROMA) {
    return null;
  }
  return Number(color.h.toFixed(1));
}
