import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConvexError } from "convex/values";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

import { PlatformOrganizationNewPage } from "@/app/pages/PlatformOrganizationNewPage";

const mockUseCurrentUser = vi.fn();
const mockUseMutation = vi.fn();
const mockUseAction = vi.fn();
const mockCreateOrganization = vi.fn();
const mockInviteFirstCoordinator = vi.fn();

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: (): ReturnType<typeof mockUseCurrentUser> => mockUseCurrentUser(),
}));

vi.mock("convex/react", () => ({
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
  useAction: (): ReturnType<typeof mockUseAction> => mockUseAction(),
}));

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: "/platform/organizations/new", element: <PlatformOrganizationNewPage /> },
      { path: "/platform/organizations", element: <div>Lista de Organizações</div> },
    ],
    { initialEntries: ["/platform/organizations/new"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("PlatformOrganizationNewPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateOrganization.mockReset().mockResolvedValue({
      organizationId: "org1",
      slug: "ong-teste",
    });
    mockInviteFirstCoordinator.mockReset().mockResolvedValue(null);
    mockUseMutation.mockReturnValue(mockCreateOrganization);
    mockUseAction.mockReturnValue(mockInviteFirstCoordinator);
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Admin Plataforma", platform_admin: true },
      isLoading: false,
      isAuthenticated: true,
    });
  });

  it("mostra permissão negada para quem não é platform_admin", () => {
    mockUseCurrentUser.mockReturnValue({
      user: { _id: "u1", nome: "Usuário Comum", platform_admin: false },
      isLoading: false,
      isAuthenticated: true,
    });

    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  });

  it("sugere o slug automaticamente a partir do nome da organização", async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    const nomeInput = screen.getByLabelText(/nome da organização/i);
    await user.type(nomeInput, "Associação Viva Bicho");

    const slugInput = screen.getByLabelText(/identificador público/i);
    expect(slugInput).toHaveValue("associacao-viva-bicho");
    expect(screen.getByText(/\/o\/associacao-viva-bicho\/denuncia/)).toBeInTheDocument();
  });

  it("bloqueia envio sem campos obrigatórios", async () => {
    const user = userEvent.setup();
    renderPage();

    const submitBtn = screen.getByRole("button", { name: /cadastrar organização/i });
    await user.click(submitBtn);

    expect(screen.getByText("Informe o nome da organização.")).toBeInTheDocument();
    expect(mockCreateOrganization).not.toHaveBeenCalled();
  });

  it("bloqueia envio com CNPJ inválido", async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    await user.type(screen.getByLabelText(/nome da organização/i), "ONG Esperança");
    await user.type(screen.getByLabelText(/cidade/i), "Porto Alegre");
    await user.type(screen.getByLabelText(/^cnpj/i), "11111111111111");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    expect(screen.getByText("CNPJ inválido.")).toBeInTheDocument();
    expect(mockCreateOrganization).not.toHaveBeenCalled();
  });

  it("cadastra organização com dados válidos e navega para listagem", async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    await user.type(screen.getByLabelText(/nome da organização/i), "ONG Esperança");
    await user.type(screen.getByLabelText(/cidade/i), "Porto Alegre");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    expect(mockCreateOrganization).toHaveBeenCalledWith({
      nome: "ONG Esperança",
      cidade: "Porto Alegre",
      slug: "ong-esperanca",
      cnpj: "11.444.777/0001-61",
      email: undefined,
      telefone: undefined,
    });
    expect(mockInviteFirstCoordinator).not.toHaveBeenCalled();

    expect(await screen.findByText("Lista de Organizações")).toBeInTheDocument();
  });

  it("cadastra organização e convida primeiro coordenador quando campos são informados", async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    await user.type(screen.getByLabelText(/nome da organização/i), "ONG Esperança");
    await user.type(screen.getByLabelText(/cidade/i), "Porto Alegre");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");

    await user.type(screen.getByLabelText(/nome do coordenador/i), "Roberto Silva");
    await user.type(screen.getByLabelText(/email do coordenador/i), "roberto@esperanca.org");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    expect(mockCreateOrganization).toHaveBeenCalledWith({
      nome: "ONG Esperança",
      cidade: "Porto Alegre",
      slug: "ong-esperanca",
      cnpj: "11.444.777/0001-61",
      email: undefined,
      telefone: undefined,
    });

    expect(mockInviteFirstCoordinator).toHaveBeenCalledWith({
      organizationId: "org1",
      nome: "Roberto Silva",
      email: "roberto@esperanca.org",
      telefone: undefined,
    });

    expect(await screen.findByText("Lista de Organizações")).toBeInTheDocument();
  });

  it("bloqueia envio se e-mail do coordenador foi informado sem o nome", async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();

    await user.type(screen.getByLabelText(/nome da organização/i), "ONG Esperança");
    await user.type(screen.getByLabelText(/cidade/i), "Porto Alegre");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");

    await user.type(screen.getByLabelText(/email do coordenador/i), "roberto@esperanca.org");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    expect(screen.getByText("Informe o nome do primeiro coordenador.")).toBeInTheDocument();
    expect(mockCreateOrganization).not.toHaveBeenCalled();
  });

  it("aponta colisão de slug no campo correspondente sem perder outros dados preenchidos", async () => {
    const user = userEvent.setup({ delay: null });
    const slugConflictError = new ConvexError({
      code: "VALIDATION_ERROR",
      message: "Já existe uma ONG com este slug.",
      errors: [
        {
          field: "slug",
          code: "SLUG_DUPLICADO",
          message: "Já existe uma ONG com este slug.",
        },
      ],
    });
    mockCreateOrganization.mockRejectedValueOnce(slugConflictError);

    renderPage();

    const nomeInput = screen.getByLabelText(/nome da organização/i);
    const cidadeInput = screen.getByLabelText(/cidade/i);
    const cnpjInput = screen.getByLabelText(/^cnpj/i);

    await user.type(nomeInput, "ONG Esperança");
    await user.type(cidadeInput, "Porto Alegre");
    await user.type(cnpjInput, "11444777000161");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    // Erro amigável mapeado pelo código no campo de slug
    expect(
      await screen.findByText("Este identificador público (slug) já está em uso por outra organização."),
    ).toBeInTheDocument();

    // Outros dados não são perdidos
    expect(nomeInput).toHaveValue("ONG Esperança");
    expect(cidadeInput).toHaveValue("Porto Alegre");
    expect(cnpjInput).toHaveValue("11.444.777/0001-61");
  });

  it("aponta colisão de CNPJ no campo correspondente sem perder outros dados preenchidos", async () => {
    const user = userEvent.setup({ delay: null });
    const cnpjConflictError = new ConvexError({
      code: "VALIDATION_ERROR",
      message: "Já existe uma ONG com este CNPJ.",
      errors: [
        {
          field: "cnpj",
          code: "CNPJ_DUPLICADO",
          message: "Já existe uma ONG com este CNPJ.",
        },
      ],
    });
    mockCreateOrganization.mockRejectedValueOnce(cnpjConflictError);

    renderPage();

    const nomeInput = screen.getByLabelText(/nome da organização/i);
    const cidadeInput = screen.getByLabelText(/cidade/i);
    const cnpjInput = screen.getByLabelText(/^cnpj/i);

    await user.type(nomeInput, "ONG Esperança");
    await user.type(cidadeInput, "Porto Alegre");
    await user.type(cnpjInput, "11444777000161");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    // Erro amigável mapeado pelo código no campo de CNPJ
    expect(
      await screen.findByText("Este CNPJ já está cadastrado em outra organização."),
    ).toBeInTheDocument();

    // Outros dados não são perdidos
    expect(nomeInput).toHaveValue("ONG Esperança");
    expect(cidadeInput).toHaveValue("Porto Alegre");
    expect(cnpjInput).toHaveValue("11.444.777/0001-61");
  });

  it("aponta colisões de slug e CNPJ ao mesmo tempo nos dois campos", async () => {
    const user = userEvent.setup({ delay: null });
    const bothConflictError = new ConvexError({
      code: "VALIDATION_ERROR",
      message: "Já existe uma ONG com este slug.",
      errors: [
        {
          field: "slug",
          code: "SLUG_DUPLICADO",
          message: "Já existe uma ONG com este slug.",
        },
        {
          field: "cnpj",
          code: "CNPJ_DUPLICADO",
          message: "Já existe uma ONG com este CNPJ.",
        },
      ],
    });
    mockCreateOrganization.mockRejectedValueOnce(bothConflictError);

    renderPage();

    await user.type(screen.getByLabelText(/nome da organização/i), "ONG Esperança");
    await user.type(screen.getByLabelText(/cidade/i), "Porto Alegre");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");

    await user.click(screen.getByRole("button", { name: /cadastrar organização/i }));

    expect(
      await screen.findByText("Este identificador público (slug) já está em uso por outra organização."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Este CNPJ já está cadastrado em outra organização."),
    ).toBeInTheDocument();
  });
});
