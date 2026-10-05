/**
 * Matematica de cor do tema: OKLCH (como os tokens de `src/index.css` sao
 * escritos) <-> sRGB, e o contraste WCAG 2 medido entre dois tokens.
 * Conversoes de Bjorn Ottosson (OKLab).
 */

export type Oklch = { l: number; c: number; h: number };

type Rgb = [number, number, number];

const OKLCH_PATTERN = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/;

export function parseOklch(value: string): Oklch {
  const match = OKLCH_PATTERN.exec(value.trim());
  if (!match) {
    throw new Error(`Cor oklch invalida: ${value}`);
  }
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) };
}

/** Escreve como os tokens de `src/index.css`: `oklch(0.56 0.118 60)`. */
export function formatOklch({ l, c, h }: Oklch): string {
  const hue = Number((((h % 360) + 360) % 360).toFixed(1)) % 360;
  return `oklch(${Number(l.toFixed(3))} ${Number(c.toFixed(3))} ${hue})`;
}

/** sRGB linear, sem recorte: fora de [0, 1] significa fora da gama. */
function oklchToLinearRgb({ l, c, h }: Oklch): Rgb {
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);

  const lp = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mp = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sp = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * lp - 3.3077115913 * mp + 0.2309699292 * sp,
    -1.2684380046 * lp + 2.6097574011 * mp - 0.3413193965 * sp,
    -0.0041960863 * lp - 0.7034186147 * mp + 1.707614701 * sp,
  ];
}

const GAMUT_TOLERANCE = 1e-4;

/** Cabe no sRGB sem que o navegador tenha de recortar (e mudar o contraste). */
export function isInSrgbGamut(color: Oklch): boolean {
  return oklchToLinearRgb(color).every(
    (channel) => channel >= -GAMUT_TOLERANCE && channel <= 1 + GAMUT_TOLERANCE,
  );
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Luminancia relativa WCAG 2, da cor ja recortada para a gama sRGB. */
function relativeLuminance(color: Oklch): number {
  const [r, g, b] = oklchToLinearRgb(color).map(clamp01);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razao de contraste WCAG 2 (1 a 21) entre duas cores `oklch(L C H)`. */
export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(parseOklch(first));
  const b = relativeLuminance(parseOklch(second));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

const toLinear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/** `#rrggbb` em OKLCH, ou `null` se nao for um hex de seis digitos. */
export function hexToOklch(hex: string): Oklch | null {
  const value = hex.trim();
  if (!HEX_PATTERN.test(value)) {
    return null;
  }

  const [r, g, b] = [1, 3, 5].map((start) =>
    toLinear(Number.parseInt(value.slice(start, start + 2), 16) / 255),
  );
  const lp = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mp = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const sp = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const l = 0.2104542553 * lp + 0.793617785 * mp - 0.0040720468 * sp;
  const a = 1.9779984951 * lp - 2.428592205 * mp + 0.4505937099 * sp;
  const bAxis = 0.0259040371 * lp + 0.7827717662 * mp - 0.808675766 * sp;
  const h = (Math.atan2(bAxis, a) * 180) / Math.PI;

  return { l, c: Math.hypot(a, bAxis), h: (h + 360) % 360 };
}
