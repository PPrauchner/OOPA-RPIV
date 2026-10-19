import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

import { PlatformOrganizationsPage } from "@/app/pages/PlatformOrganizationsPage";

const mockUseCurrentUser = vi.fn();
const mockUseQuery = vi.fn();
const mockUseAction = vi.fn();
const mockUseMutation = vi.fn();
const mockInviteCoordinator = vi.fn();
const mockResendInvite = vi.fn();

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: (): ReturnType<typeof mockUseCurrentUser> => mockUseCurrentUser(),
}));

vi.mock("convex/react", () => ({
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
  useAction: (actionRef: unknown): ReturnType<typeof mockUseAction> => {
    return mockUseAction(actionRef);
  },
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
    mockUseMutation.mockReturnValue(vi.fn());
    mockUseAction.mockImplementation(() => {
      return mockInviteCoordinator;
    });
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
        coordenador: { status: "nenhum" },
      },
    ]);

    renderPage();

    expect(screen.getByText("ONG Esperança Animal")).toBeInTheDocument();
    expect(screen.getByText("esperanca-animal")).toBeInTheDocument();
    expect(screen.getByText("Porto Alegre")).toBeInTheDocument();
    expect(screen.getByText("11.444.777/0001-61")).toBeInTheDocument();
    expect(screen.getByText("Ativa")).toBeInTheDocument();
    expect(screen.getByText("Não convidado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /convidar/i })).toBeInTheDocument();
  });

  it("mostra coordenador ativo com nome e e-mail", () => {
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
        situacao: "ativa",
        criado_em: 1234567,
        coordenador: {
          status: "ativo",
          nome: "Coordenador Carlos",
          email: "carlos@ong.org",
        },
      },
    ]);

    renderPage();

    expect(screen.getByText("Ativo")).toBeInTheDocument();
    expect(screen.getByText("Coordenador Carlos")).toBeInTheDocument();
    expect(screen.getByText("carlos@ong.org")).toBeInTheDocument();
  });

  it("mostra convite pendente com opção de reenviar", async () => {
    const user = userEvent.setup({ delay: null });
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
        situacao: "ativa",
        criado_em: 1234567,
        coordenador: {
          status: "pendente",
          email: "carlos@ong.org",
          nome: "Carlos",
        },
      },
    ]);
    mockUseAction.mockReturnValue(mockResendInvite);
    mockResendInvite.mockResolvedValueOnce(null);

    renderPage();

    expect(screen.getByText("Pendente")).toBeInTheDocument();
    expect(screen.getByText("carlos@ong.org")).toBeInTheDocument();

    const resendBtn = screen.getByRole("button", { name: /reenviar/i });
    await user.click(resendBtn);

    expect(mockResendInvite).toHaveBeenCalledWith({ organizationId: "org1" });
    expect(await screen.findByText(/convite reenviado com sucesso/i)).toBeInTheDocument();
  });

  it("permite abrir modal e enviar convite para o primeiro coordenador", async () => {
    const user = userEvent.setup({ delay: null });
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
        situacao: "ativa",
        criado_em: 1234567,
        coordenador: { status: "nenhum" },
      },
    ]);
    mockUseAction.mockReturnValue(mockInviteCoordinator);
    mockInviteCoordinator.mockResolvedValueOnce(null);

    renderPage();

    // Clica em Convidar
    const inviteBtn = screen.getByRole("button", { name: /convidar/i });
    await user.click(inviteBtn);

    // Modal abre
    expect(screen.getByRole("heading", { name: /convidar primeiro coordenador/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/nome do coordenador/i), "Mariana Silva");
    await user.type(screen.getByLabelText(/email do coordenador/i), "mariana@ong.org");

    const submitBtn = screen.getByRole("button", { name: /enviar convite/i });
    await user.click(submitBtn);

    expect(mockInviteCoordinator).toHaveBeenCalledWith({
      organizationId: "org1",
      nome: "Mariana Silva",
      email: "mariana@ong.org",
      telefone: undefined,
    });

    expect(await screen.findByText(/convite enviado com sucesso para mariana@ong.org/i)).toBeInTheDocument();
  });
});
