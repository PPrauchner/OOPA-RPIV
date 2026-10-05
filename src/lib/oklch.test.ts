import { describe, expect, it } from "vitest";

import { contrastRatio, formatOklch, hexToOklch, isInSrgbGamut } from "@/lib/oklch";

describe("contrastRatio", () => {
  it("mede o contraste WCAG entre duas cores oklch", () => {
    expect(contrastRatio("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 1);
    expect(contrastRatio("oklch(0.5 0 0)", "oklch(0.5 0 0)")).toBeCloseTo(1, 5);
  });

  it("nao depende da ordem das cores", () => {
    const a = "oklch(0.56 0.118 60)";
    const b = "oklch(0.985 0.012 84)";
    expect(contrastRatio(a, b)).toBeCloseTo(contrastRatio(b, a), 10);
  });
});

describe("hexToOklch", () => {
  it("converte hex de seis digitos para OKLCH", () => {
    const white = hexToOklch("#FFFFFF");
    expect(white?.l).toBeCloseTo(1, 3);
    expect(white?.c).toBeCloseTo(0, 3);

    const red = hexToOklch("#ff0000");
    expect(red?.l).toBeCloseTo(0.628, 3);
    expect(red?.c).toBeCloseTo(0.258, 3);
    expect(red?.h).toBeCloseTo(29.2, 1);
  });

  it("recusa o que nao e hex de seis digitos", () => {
    for (const invalid of ["", "fff", "#fff", "#12345g", "vermelho"]) {
      expect(hexToOklch(invalid)).toBeNull();
    }
  });
});

describe("isInSrgbGamut", () => {
  it("distingue cor exibivel de cor que o navegador teria de recortar", () => {
    expect(isInSrgbGamut({ l: 0.56, c: 0.118, h: 60 })).toBe(true);
    expect(isInSrgbGamut({ l: 0.5, c: 0.3, h: 100 })).toBe(false);
  });
});

describe("formatOklch", () => {
  it("escreve como os tokens do tema, com o matiz entre 0 e 360", () => {
    expect(formatOklch({ l: 0.56, c: 0.118, h: 60 })).toBe("oklch(0.56 0.118 60)");
    expect(formatOklch({ l: 0.5604, c: 0.1, h: -30 })).toBe("oklch(0.56 0.1 330)");
    expect(formatOklch({ l: 0.5, c: 0.1, h: 390.04 })).toBe("oklch(0.5 0.1 30)");
    expect(formatOklch({ l: 0.5, c: 0.1, h: 359.97 })).toBe("oklch(0.5 0.1 0)");
  });
});
