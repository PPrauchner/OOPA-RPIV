import { useEffect } from "react";

import { brandThemeOverrides } from "@/lib/brandTheme";

/**
 * Pinta o tema com o matiz da ONG ativa: o destaque com a cor de marca, a
 * casca com a cor de superficie (ou a de marca, se a ONG nao escolheu uma). Trocar de ONG troca a identidade
 * visual junto — por isso a limpeza remove os tokens antes de aplicar os
 * proximos: token que sobra de outra ONG seria marca alheia na tela.
 */
export function useBrandTheme(
  corMarca: string | null | undefined,
  corSuperficie?: string | null,
): void {
  useEffect(() => {
    const overrides = brandThemeOverrides(corMarca, corSuperficie);
    const raiz = document.documentElement;

    for (const [token, valor] of Object.entries(overrides)) {
      raiz.style.setProperty(token, valor);
    }

    return () => {
      for (const token of Object.keys(overrides)) {
        raiz.style.removeProperty(token);
      }
    };
  }, [corMarca, corSuperficie]);
}
