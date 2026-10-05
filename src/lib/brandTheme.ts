/**
 * A cor de marca da ONG entra no tema como **matiz**, nunca como paleta: de
 * cada token de marca preservamos a luminosidade e a croma do tema padrao
 * ("Caramelo", `src/index.css`) e trocamos so o angulo de matiz. E o que
 * mantem os contrastes que o uso em campo, sob sol, exige — uma ONG nao
 * consegue configurar um tema ilegivel.
 *
 * So os tokens que a marca de fato colore entram aqui. Cor de dado (`--chart-*`,
 * severidade) e superficie (`--background`, `--accent`) seguem o tema padrao:
 * o vermelho de uma ocorrencia grave nao e assunto de marca.
 */

/** L e C de cada token de marca, como estao em `:root` de `src/index.css`. */
const BRAND_TOKENS = {
  "--primary": [0.56, 0.118],
  "--ring": [0.62, 0.11],
  "--sidebar-primary": [0.72, 0.115],
  "--sidebar-ring": [0.72, 0.115],
} as const satisfies Record<string, readonly [number, number]>;

/** Abaixo disso a cor e cinza: nao ha matiz de onde derivar tema. */
const MIN_CHROMA = 0.01;

export type BrandThemeOverrides = Record<string, string>;

/**
 * Os overrides de token para a cor de marca informada. Cor ausente, mal
 * formada ou acinzentada devolve nenhum override — a ONG fica no tema padrao,
 * que e o estado de quem ainda nao personalizou nada.
 */
export function brandThemeOverrides(corMarca: string | null | undefined): BrandThemeOverrides {
  const hue = brandHue(corMarca);
  if (hue === null) {
    return {};
  }

  const overrides: BrandThemeOverrides = {};
  for (const [token, [lightness, chroma]] of Object.entries(BRAND_TOKENS)) {
    overrides[token] = `oklch(${lightness} ${chroma} ${hue})`;
  }
  return overrides;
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
  return [0, 2, 4].map((start) => Number.parseInt(digits.slice(start, start + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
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
  return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}
