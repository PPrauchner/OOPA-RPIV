import { render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PublicLayout } from "@/app/layouts/PublicLayout";

type PublicBrand = {
  nome_exibido: string;
  logo_url: string | null;
  cor_marca: string | null;
};

let publicBrandResult: PublicBrand | undefined;

vi.mock("convex/react", () => ({
  useQuery: (reference: Parameters<typeof getFunctionName>[0]) => {
    const name = getFunctionName(reference);
    if (name.includes("publicBrand")) {
      return publicBrandResult;
    }
    return undefined;
  },
}));

function renderLayout(slug = "opaa") {
  return render(
    <MemoryRouter initialEntries={[`/o/${slug}/denuncia`]}>
      <Routes>
        <Route element={<PublicLayout />} path="/o/:slug/denuncia">
          <Route element={<div data-testid="pagina-filha">Formulário de denúncia</div>} index />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("PublicLayout e a marca da ONG do slug", () => {
  const TOKENS_DE_MARCA = ["--primary", "--ring", "--sidebar-primary", "--sidebar-ring"];
  const raiz = () => document.documentElement;

  beforeEach(() => {
    publicBrandResult = {
      nome_exibido: "Patas do Pampa",
      logo_url: "https://cdn.example/patas.png",
      cor_marca: "#1f6fa8",
    };
  });

  afterEach(() => {
    for (const token of TOKENS_DE_MARCA) {
      raiz().style.removeProperty(token);
    }
  });

  it("exibe logo, nome e cor da ONG do slug", () => {
    renderLayout("patas-do-pampa");

    const logo = screen.getByRole("img", { name: "Patas do Pampa" });
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute("src", "https://cdn.example/patas.png");

    expect(screen.getByText("Patas do Pampa")).toBeInTheDocument();
    expect(screen.getByText("Canal de denúncias")).toBeInTheDocument();

    for (const token of TOKENS_DE_MARCA) {
      expect(raiz().style.getPropertyValue(token)).toMatch(/^oklch\(/);
    }

    expect(screen.getByTestId("pagina-filha")).toBeInTheDocument();
  });

  it("ONG sem personalização exibe tema padrão sem tela quebrada", () => {
    publicBrandResult = {
      nome_exibido: "ONG Sem Marca",
      logo_url: null,
      cor_marca: null,
    };

    renderLayout("ong-sem-marca");

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("ONG Sem Marca")).toBeInTheDocument();
    expect(screen.getByText("Canal de denúncias")).toBeInTheDocument();

    for (const token of TOKENS_DE_MARCA) {
      expect(raiz().style.getPropertyValue(token)).toBe("");
    }
  });

  it("nomeia a aba do navegador com o nome da ONG e restaura ao desmontar", () => {
    const original = document.title;
    const { unmount } = renderLayout("patas-do-pampa");

    expect(document.title).toBe("Patas do Pampa");

    unmount();
    expect(document.title).toBe(original);
  });

  it("direciona o link do cabeçalho para a rota de denúncia do slug", () => {
    renderLayout("patas-do-pampa");

    const link = screen.getByRole("link", { name: /patas do pampa/i });
    expect(link).toHaveAttribute("href", "/o/patas-do-pampa/denuncia");
  });
});
