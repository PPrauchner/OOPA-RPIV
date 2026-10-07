import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { getFunctionName } from "convex/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { AppLayout } from "@/app/layouts/AppLayout";

const mockUsePermissions = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

const PRIMEIRA = { _id: "org_1", nome: "ONG Primeira", slug: "primeira" };
const SEGUNDA = { _id: "org_2", nome: "ONG Segunda", slug: "segunda" };
let ongAtiva: typeof PRIMEIRA | null | undefined = PRIMEIRA;

type Marca = {
  nome_exibido: string;
  logo_url: string | null;
  cor_marca: string | null;
  cor_superficie?: string | null;
};

/** A marca acompanha a ONG ativa, como `organization.brand` faz no backend. */
let marcas: Record<string, Marca> = {};

vi.mock("convex/react", () => ({
  useQuery: (reference: Parameters<typeof getFunctionName>[0]) => {
    const name = getFunctionName(reference);
    if (name.includes("activeOrganization")) {
      return ongAtiva;
    }
    if (name.includes("organization:brand")) {
      return ongAtiva ? marcas[ongAtiva._id] : undefined;
    }
    return 0;
  },
}));

vi.mock("@/components/OrganizationSwitcher", () => ({
  OrganizationSwitcher: () => <div data-testid="organization-switcher" />,
}));

vi.mock("@convex-dev/auth/react", () => ({
  useAuthActions: () => ({ signOut: vi.fn() }),
}));

vi.mock("@/components/ProtectedRoute", () => ({
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

/**
 * A busca tambem guarda estado local — o termo digitado e o painel aberto. O
 * dublê mantem um campo controlado para a sonda: se o texto sobrevive a troca
 * de ONG, o resultado da ONG anterior tambem sobreviveria.
 */
vi.mock("@/components/GlobalSearch", () => ({
  GlobalSearch: () => {
    const [termo, setTermo] = useState("");

    return (
      <input
        aria-label="Busca global"
        onChange={(event) => setTermo(event.target.value)}
        value={termo}
      />
    );
  },
}));

function renderLayout(permissions: string[], pathname = "/") {
  mockUsePermissions.mockReturnValue({
    user: { nome: "Ana" },
    isAuthenticated: true,
    can: (permission: string) => permissions.includes(permission),
    canAny: (required: readonly string[]) =>
      required.some((permission) => permissions.includes(permission)),
  });

  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <AppLayout />
    </MemoryRouter>,
  );
}

const ALL = [
  "dogs.read",
  "people.read",
  "bairros.manage",
  "services.manage",
  "supplies.manage",
  "occurrences.read",
  "public_reports.triage",
  "occurrences.create_adocao",
  "adoptions.read",
  "castration.read",
  "rescues.read",
  "appointments.read",
  "reports.read",
  "users.invite",
  "system.audit_log",
];

beforeEach(() => {
  mockUsePermissions.mockReset();
  ongAtiva = PRIMEIRA;
  marcas = {};
});

describe("AppLayout", () => {
  it("mostra o menu agrupado por módulo", () => {
    renderLayout(ALL, "/dogs");

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    for (const label of ["Cadastros", "Ocorrências", "Adoções e devoluções", "Gestão"]) {
      expect(within(nav).getByRole("button", { name: label })).toBeInTheDocument();
    }
    // A seção da rota atual abre sozinha.
    expect(within(nav).getByRole("link", { name: "Animais" })).toHaveAttribute(
      "href",
      "/dogs",
    );
  });

  it("abre só a seção da rota atual e deixa as outras recolhidas", async () => {
    renderLayout(ALL, "/dogs");

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getByRole("button", { name: "Cadastros" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(within(nav).getByRole("button", { name: "Gestão" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(within(nav).queryByRole("link", { name: "Relatórios" })).not.toBeInTheDocument();

    await userEvent.click(within(nav).getByRole("button", { name: "Gestão" }));

    expect(within(nav).getByRole("link", { name: "Relatórios" })).toHaveAttribute(
      "href",
      "/reports",
    );
  });

  it("mantém o bloco de acesso rápido sempre visível", () => {
    renderLayout(ALL, "/reports");

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getByRole("link", { name: "Início" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Identificar" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Calendário" })).toBeInTheDocument();
  });

  it("abre o portal público de denúncias da ONG ativa fora do app", () => {
    renderLayout(ALL, "/occurrences");

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    const portal = within(nav).getByRole("link", { name: "Portal de denúncias" });
    expect(portal).toHaveAttribute("href", "/o/primeira/denuncia");
    expect(portal).toHaveAttribute("target", "_blank");
  });

  it("esconde o portal de denúncias quando não há ONG ativa", () => {
    ongAtiva = null;
    renderLayout(ALL, "/occurrences");

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).queryByRole("link", { name: "Portal de denúncias" })).not.toBeInTheDocument();
  });

  it("esconde módulos sem permissão, incluindo o título da seção", () => {
    renderLayout(["dogs.read"], "/dogs");

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getByRole("button", { name: "Cadastros" })).toBeInTheDocument();
    expect(within(nav).queryByRole("button", { name: "Operação" })).not.toBeInTheDocument();
    expect(
      within(nav).queryByRole("button", { name: "Adoções e devoluções" }),
    ).not.toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: "Insumos" })).not.toBeInTheDocument();
  });

  it("mantém a barra inferior com os itens de campo permitidos", () => {
    renderLayout(ALL);

    const bottom = screen.getByRole("navigation", { name: "Navegação inferior" });
    expect(within(bottom).getAllByRole("link")).toHaveLength(5);
    expect(within(bottom).getByRole("link", { name: "Ocorrências" })).toHaveAttribute(
      "href",
      "/occurrences",
    );
  });

  it("troca sidebar por barra inferior no breakpoint lg", () => {
    renderLayout(ALL);

    const sidebar = screen.getByRole("complementary");
    expect(sidebar.className).toContain("hidden");
    expect(sidebar.className).toContain("lg:flex");

    const bottom = screen.getByRole("navigation", { name: "Navegação inferior" });
    expect(bottom.className).toContain("lg:hidden");
    // Respeita a área segura do iOS em telas estreitas.
    expect(bottom.className).toContain("pb-[env(safe-area-inset-bottom)]");

    expect(screen.getByRole("banner").className).toContain("lg:hidden");
  });

  it("mantém alvos de toque de 44px na barra inferior", () => {
    renderLayout(ALL);

    const bottom = screen.getByRole("navigation", { name: "Navegação inferior" });
    for (const link of within(bottom).getAllByRole("link")) {
      expect(link.className).toContain("min-h-12");
      expect(link.className).toContain("min-w-11");
    }
  });

  it("reduz a barra inferior quando faltam permissões", () => {
    renderLayout(["dogs.read"]);

    const bottom = screen.getByRole("navigation", { name: "Navegação inferior" });
    expect(within(bottom).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Início",
      "Identificar",
      "Animais",
    ]);
  });
});

/**
 * Uma página que guarda estado local — o que sobreviveria a uma troca de ONG se
 * a aplicação não fosse remontada. Serve de sonda: se o texto digitado ainda
 * está em tela depois da troca, dado da ONG anterior também estaria.
 */
function PaginaComEstado() {
  const [rascunho, setRascunho] = useState("");

  return (
    <input
      aria-label="Rascunho"
      onChange={(event) => setRascunho(event.target.value)}
      value={rascunho}
    />
  );
}

describe("AppLayout e a ONG ativa", () => {
  it("mostra o seletor de organização na sidebar e no cabeçalho móvel", () => {
    renderLayout(ALL);

    // Um por barra: a sidebar some no mobile, e o cabeçalho móvel some no
    // desktop — quem tem mais de um vínculo precisa alcançar a troca nos dois.
    expect(screen.getAllByTestId("organization-switcher")).toHaveLength(2);
  });

  it("descarta o estado da ONG anterior ao trocar de organização", async () => {
    mockUsePermissions.mockReturnValue({
      user: { nome: "Ana" },
      isAuthenticated: true,
      can: () => true,
      canAny: () => true,
    });

    const { rerender } = render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppLayout />} path="/">
            <Route element={<PaginaComEstado />} index />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByRole("textbox", { name: "Rascunho" }), "ONG Primeira");
    expect(screen.getByRole("textbox", { name: "Rascunho" })).toHaveValue("ONG Primeira");

    ongAtiva = SEGUNDA;
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppLayout />} path="/">
            <Route element={<PaginaComEstado />} index />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("textbox", { name: "Rascunho" })).toHaveValue("");
  });

  it("descarta tambem o estado da busca global ao trocar de organização", async () => {
    const { rerender } = renderLayout(ALL);

    const busca = screen.getAllByRole("textbox", { name: "Busca global" })[0];
    await userEvent.type(busca, "rex");
    expect(busca).toHaveValue("rex");

    ongAtiva = SEGUNDA;
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <AppLayout />
      </MemoryRouter>,
    );

    for (const busca of screen.getAllByRole("textbox", { name: "Busca global" })) {
      expect(busca).toHaveValue("");
    }
  });

  it("segura a página enquanto a ONG ativa não resolveu, em vez de montá-la duas vezes", () => {
    ongAtiva = undefined;
    mockUsePermissions.mockReturnValue({
      user: { nome: "Ana" },
      isAuthenticated: true,
      can: () => true,
      canAny: () => true,
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppLayout />} path="/">
            <Route element={<PaginaComEstado />} index />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    // "Carregando" e "sem ONG" sao estados diferentes: renderizar a pagina com
    // uma key provisoria a remontaria um round-trip depois, em todo
    // carregamento do app.
    expect(screen.queryByRole("textbox", { name: "Rascunho" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

describe("AppLayout e a marca da ONG ativa", () => {
  const TOKENS_DE_MARCA = [
    "--primary",
    "--ring",
    "--sidebar-primary",
    "--sidebar-ring",
    "--sidebar",
    "--sidebar-accent",
    "--sidebar-border",
  ];
  const raiz = () => document.documentElement;

  function rerenderLayout(rerender: ReturnType<typeof render>["rerender"]) {
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <AppLayout />
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    marcas = {
      org_1: {
        nome_exibido: "Patas do Pampa",
        logo_url: "https://cdn.example/patas.png",
        cor_marca: "#1f6fa8",
      },
      org_2: { nome_exibido: "Abrigo Segunda", logo_url: null, cor_marca: "#2f8f3a" },
    };
  });

  afterEach(() => {
    for (const token of TOKENS_DE_MARCA) {
      raiz().style.removeProperty(token);
    }
  });

  it("apresenta a casca com o nome, o logo e a cor da ONG ativa", () => {
    renderLayout(ALL);

    // Sidebar e cabecalho movel: a marca esta nas duas barras.
    expect(screen.getAllByRole("img", { name: "Patas do Pampa" })).toHaveLength(2);
    expect(screen.getAllByRole("img", { name: "Patas do Pampa" })[0]).toHaveAttribute(
      "src",
      "https://cdn.example/patas.png",
    );
    for (const token of TOKENS_DE_MARCA) {
      expect(raiz().style.getPropertyValue(token)).toMatch(/^oklch\(/);
    }
  });

  it("pinta a casca com a cor de superficie da ONG ativa", () => {
    marcas.org_1 = { ...marcas.org_1, cor_superficie: "#2f8f3a" };
    renderLayout(ALL);

    const matiz = (token: string) =>
      Number(/ ([\d.]+)\)$/.exec(raiz().style.getPropertyValue(token))?.[1]);
    // Verde na casca, azul no destaque.
    expect(matiz("--sidebar")).toBeGreaterThan(120);
    expect(matiz("--sidebar")).toBeLessThan(160);
    expect(matiz("--primary")).toBeGreaterThan(220);
  });

  it("troca logo, nome e cor junto com a ONG ativa", () => {
    const { rerender } = renderLayout(ALL);
    const corDaPrimeira = raiz().style.getPropertyValue("--primary");

    ongAtiva = SEGUNDA;
    rerenderLayout(rerender);

    expect(screen.queryByRole("img", { name: "Patas do Pampa" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Abrigo Segunda")).toHaveLength(2);
    expect(raiz().style.getPropertyValue("--primary")).toMatch(/^oklch\(/);
    expect(raiz().style.getPropertyValue("--primary")).not.toBe(corDaPrimeira);
  });

  it("volta ao tema padrao quando a nova ONG ativa nao tem cor de marca", () => {
    marcas.org_2 = { nome_exibido: "Abrigo Segunda", logo_url: null, cor_marca: null };
    const { rerender } = renderLayout(ALL);

    ongAtiva = SEGUNDA;
    rerenderLayout(rerender);

    // Token que sobrasse da ONG anterior seria a marca dela na tela da outra.
    for (const token of TOKENS_DE_MARCA) {
      expect(raiz().style.getPropertyValue(token)).toBe("");
    }
  });

  it("nomeia a aba do navegador com a ONG ativa", () => {
    const original = document.title;
    const { rerender, unmount } = renderLayout(ALL);
    expect(document.title).toBe("Patas do Pampa");

    ongAtiva = SEGUNDA;
    rerenderLayout(rerender);
    expect(document.title).toBe("Abrigo Segunda");

    // Restaurar o titulo da ONG anterior seria marca alheia na aba.
    unmount();
    expect(document.title).toBe(original);
  });
});
