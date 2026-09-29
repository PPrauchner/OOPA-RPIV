import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { PlatformLayout } from "@/app/layouts/PlatformLayout";

const mockUseConvexAuth = vi.fn();
const mockUseCurrentUser = vi.fn();
const mockSignOut = vi.fn();

vi.mock("@convex-dev/auth/react", () => ({
  useConvexAuth: (): ReturnType<typeof mockUseConvexAuth> => mockUseConvexAuth(),
  useAuthActions: () => ({ signOut: mockSignOut }),
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: (): ReturnType<typeof mockUseCurrentUser> => mockUseCurrentUser(),
}));

function renderLayout(initialEntry = "/platform/organizations") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<PlatformLayout />} path="/platform">
          <Route element={<div>Conteúdo da Plataforma</div>} path="organizations" />
        </Route>
        <Route element={<div>Página de Login</div>} path="/login" />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PlatformLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redireciona para /login se não autenticado", () => {
    mockUseConvexAuth.mockReturnValue({ isLoading: false, isAuthenticated: false });
    mockUseCurrentUser.mockReturnValue({ user: null, isLoading: false, isAuthenticated: false });

    renderLayout();

    expect(screen.getByText("Página de Login")).toBeInTheDocument();
  });

  it("mostra permissão negada se usuário autenticado não for platform_admin", () => {
    mockUseConvexAuth.mockReturnValue({ isLoading: false, isAuthenticated: true });
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Membro da ONG", platform_admin: false },
      isLoading: false,
      isAuthenticated: true,
    });

    renderLayout();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
    expect(
      screen.getByText("Apenas administradores da plataforma têm acesso ao console."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Conteúdo da Plataforma")).not.toBeInTheDocument();
  });

  it("renderiza cabeçalho neutro da plataforma e conteúdo para platform_admin", () => {
    mockUseConvexAuth.mockReturnValue({ isLoading: false, isAuthenticated: true });
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Admin do Sistema", platform_admin: true },
      isLoading: false,
      isAuthenticated: true,
    });

    renderLayout();

    expect(screen.getByText("Console da Plataforma")).toBeInTheDocument();
    expect(screen.getByText("Admin da Plataforma")).toBeInTheDocument();
    expect(screen.getByText("Organizações")).toBeInTheDocument();
    expect(screen.getByText("Conteúdo da Plataforma")).toBeInTheDocument();
  });

  it("permite fazer logout clicando em Sair", async () => {
    const user = userEvent.setup();
    mockUseConvexAuth.mockReturnValue({ isLoading: false, isAuthenticated: true });
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Admin do Sistema", platform_admin: true },
      isLoading: false,
      isAuthenticated: true,
    });

    renderLayout();

    const sairBtn = screen.getByRole("button", { name: /sair/i });
    await user.click(sairBtn);

    expect(mockSignOut).toHaveBeenCalled();
  });
});
