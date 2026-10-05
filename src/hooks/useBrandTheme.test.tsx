import { renderHook } from "@testing-library/react";

import { useBrandTheme } from "@/hooks/useBrandTheme";

function tokenAplicado(token: string) {
  return document.documentElement.style.getPropertyValue(token);
}

describe("useBrandTheme", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("style");
  });

  it("aplica o matiz da ONG nos tokens do documento", () => {
    renderHook(() => useBrandTheme("#1f5ca8"));

    expect(tokenAplicado("--primary")).toBe("oklch(0.56 0.118 256.1)");
    expect(tokenAplicado("--sidebar-primary")).toBe("oklch(0.72 0.115 256.1)");
  });

  it("ONG sem cor nao deixa token aplicado, e o tema padrao vale", () => {
    renderHook(() => useBrandTheme(null));

    expect(tokenAplicado("--primary")).toBe("");
  });

  it("trocar de ONG troca o tema junto", () => {
    const { rerender } = renderHook<void, { cor: string | null }>(({ cor }) => useBrandTheme(cor), {
      initialProps: { cor: "#1f5ca8" },
    });

    rerender({ cor: "#2f7d3a" });
    expect(tokenAplicado("--primary")).toBe("oklch(0.56 0.118 146.1)");

    rerender({ cor: null });
    expect(tokenAplicado("--primary")).toBe("");
  });
});
