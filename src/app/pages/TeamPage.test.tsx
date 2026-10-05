import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { TeamPage } from "@/app/pages/TeamPage";

const mockUsePermissions = vi.fn();
const mockUsePaginatedQuery = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery_experimental: () => ({ status: "success", data: [] }),
  usePaginatedQuery_experimental: (): ReturnType<typeof mockUsePaginatedQuery> =>
    mockUsePaginatedQuery(),
}));

function renderPage() {
  render(
    <MemoryRouter>
      <TeamPage />
    </MemoryRouter>,
  );
}

const loadMore = vi.fn();

describe("TeamPage", () => {
  beforeEach(() => {
    mockUsePermissions.mockReturnValue({ canAny: () => true });
  });

  it("mostra acesso negado sem permissão de equipe", () => {
    mockUsePermissions.mockReturnValue({ canAny: () => false });
    mockUsePaginatedQuery.mockReturnValue({
      status: "pending",
      data: undefined,
      canLoadMore: false,
      loadMore,
    });

    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  });

  it("mostra o carregamento enquanto a equipe não chega", () => {
    mockUsePaginatedQuery.mockReturnValue({
      status: "pending",
      data: undefined,
      canLoadMore: false,
      loadMore,
    });

    renderPage();

    expect(screen.getByText("Carregando...")).toBeInTheDocument();
  });

  it("mostra o estado vazio quando nenhum vínculo aparece", () => {
    mockUsePaginatedQuery.mockReturnValue({
      status: "success",
      data: [],
      canLoadMore: false,
      loadMore,
    });

    renderPage();

    expect(screen.getByText("Nenhum membro encontrado")).toBeInTheDocument();
  });

  it("mostra erro quando a equipe não carrega", () => {
    mockUsePaginatedQuery.mockReturnValue({
      status: "error",
      data: [],
      canLoadMore: false,
      error: new Error("falha"),
      loadMore,
    });

    renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar a equipe",
    );
  });

  it("lista os vínculos desta ONG com a situação de cada um", () => {
    mockUsePaginatedQuery.mockReturnValue({
      status: "success",
      data: [
        {
          _id: "user1",
          nome: "Carla Agente",
          email: "carla@ong.local",
          organizacao: "Prefeitura",
          ativo: false,
        },
      ],
      canLoadMore: false,
      loadMore,
    });

    renderPage();

    const ficha = screen.getByRole("link", { name: /carla agente/i });
    expect(ficha).toHaveAttribute("href", "/team/user1");
    expect(ficha).toHaveTextContent("Vínculo inativo");
  });
});
