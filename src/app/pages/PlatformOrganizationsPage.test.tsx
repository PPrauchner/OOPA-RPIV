import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

import { PlatformOrganizationsPage } from "@/app/pages/PlatformOrganizationsPage";

const mockUseCurrentUser = vi.fn();
const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: (): ReturnType<typeof mockUseCurrentUser> => mockUseCurrentUser(),
}));

vi.mock("convex/react", () => ({
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
}));

function renderPage() {
  const router = createMemoryRouter([
    { path: "/platform/organizations", element: <PlatformOrganizationsPage /> },
  ], { initialEntries: ["/platform/organizations"] });
  return render(<RouterProvider router={router} />);
}

describe("PlatformOrganizationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // useMutation retorna uma função; sem isso o componente lança ao tentar chamar a mutation
    mockUseMutation.mockReturnValue(vi.fn());
  });

  it("mostra permissão negada para quem não é platform_admin", () => {
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Usuário Comum", platform_admin: false },
      isLoading: false,
      isAuthenticated: true,
    });
    mockUseQuery.mockReturnValue(undefined);

    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
    expect(
      screen.getByText("Apenas administradores da plataforma têm acesso a este console."),
    ).toBeInTheDocument();
  });

  it("mostra loading skeleton enquanto a query de organizações está carregando", () => {
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Admin Plataforma", platform_admin: true },
      isLoading: false,
      isAuthenticated: true,
    });
    mockUseQuery.mockReturnValue(undefined);

    renderPage();

    expect(screen.getByText("Organizações")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("mostra estado vazio quando não há nenhuma organização", () => {
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Admin Plataforma", platform_admin: true },
      isLoading: false,
      isAuthenticated: true,
    });
    mockUseQuery.mockReturnValue([]);

    renderPage();

    expect(screen.getByText("Nenhuma organização cadastrada")).toBeInTheDocument();
    expect(
      screen.getByText("Cadastre a primeira organização para disponibilizar o canal público e os acessos da ONG."),
    ).toBeInTheDocument();
  });

  it("renderiza a tabela de organizações com dados institucionais, slug e situação", () => {
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Admin Plataforma", platform_admin: true },
      isLoading: false,
      isAuthenticated: true,
    });
    mockUseQuery.mockReturnValue([
      {
        _id: "org1",
        _creationTime: 1234567,
        nome: "ONG Esperança Animal",
        slug: "esperanca-animal",
        cidade: "Porto Alegre",
        cnpj: "11444777000161",
        email: "contato@esperanca.org",
        situacao: "ativa",
        criado_em: 1234567,
      },
    ]);

    renderPage();

    expect(screen.getByText("ONG Esperança Animal")).toBeInTheDocument();
    expect(screen.getByText("esperanca-animal")).toBeInTheDocument();
    expect(screen.getByText("Porto Alegre")).toBeInTheDocument();
    expect(screen.getByText("11.444.777/0001-61")).toBeInTheDocument();
    expect(screen.getByText("Ativa")).toBeInTheDocument();
  });
});
