import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

import { OrganizationSettingsPage } from "@/app/pages/OrganizationSettingsPage";

function renderPage() {
  const router = createMemoryRouter([
    { path: "/", element: <OrganizationSettingsPage /> },
  ]);
  return render(<RouterProvider router={router} />);
}

const mockUsePermissions = vi.fn();
const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();
const mockUpdateOrganization = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
}));

describe("OrganizationSettingsPage", () => {
  beforeEach(() => {
    mockUpdateOrganization.mockReset().mockResolvedValue("org1");
    mockUseMutation.mockReturnValue(mockUpdateOrganization);
    mockUseQuery.mockReturnValue(null);
  });

  it("mostra acesso negado sem organization.manage", () => {
    mockUsePermissions.mockReturnValue({ can: () => false });

    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  });

  it("bloqueia envio com CNPJ inválido", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });

    renderPage();

    await user.type(screen.getByLabelText(/razão social/i), "ONG OOPA");
    await user.type(screen.getByLabelText(/^cnpj/i), "11111111111111");
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(screen.getAllByText("CNPJ inválido.").length).toBeGreaterThan(0);
    expect(mockUpdateOrganization).not.toHaveBeenCalled();
  });

  it("salva com razão social e CNPJ válidos", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });

    renderPage();

    await user.type(screen.getByLabelText(/razão social/i), "ONG OOPA Proteção Animal");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(mockUpdateOrganization).toHaveBeenCalledWith(
      expect.objectContaining({
        razao_social: "ONG OOPA Proteção Animal",
        cnpj: "11.444.777/0001-61",
      }),
    );
    expect(await screen.findByText("Dados da ONG salvos.")).toBeInTheDocument();
  });

  it("salva a cor de marca escolhida", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });

    renderPage();

    await user.type(screen.getByLabelText(/razão social/i), "ONG OOPA");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");
    fireEvent.input(screen.getByLabelText(/cor de marca/i), {
      target: { value: "#1f5ca8" },
    });
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(mockUpdateOrganization).toHaveBeenCalledWith(
      expect.objectContaining({ cor_marca: "#1f5ca8" }),
    );
  });

  it("volta ao tema padrao ao remover a cor da ONG", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });
    mockUseQuery.mockReturnValue({
      _id: "settings1",
      razao_social: "ONG OOPA",
      cnpj: "11444777000161",
      bairro_nome: null,
      logo_url: null,
      cor_marca: "#1f5ca8",
    });

    renderPage();

    await user.click(screen.getByRole("button", { name: /usar o tema padrão/i }));
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(mockUpdateOrganization).toHaveBeenCalledWith(
      expect.objectContaining({ cor_marca: undefined }),
    );
  });

  it("salva a cor da barra lateral escolhida", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });

    renderPage();

    await user.type(screen.getByLabelText(/razão social/i), "ONG OOPA");
    await user.type(screen.getByLabelText(/^cnpj/i), "11444777000161");
    fireEvent.input(screen.getByLabelText(/cor da barra lateral/i), {
      target: { value: "#2f7d3a" },
    });
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(mockUpdateOrganization).toHaveBeenCalledWith(
      expect.objectContaining({ cor_superficie: "#2f7d3a" }),
    );
  });

  it("a barra lateral volta a seguir a cor de marca", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });
    mockUseQuery.mockReturnValue({
      _id: "settings1",
      razao_social: "ONG OOPA",
      cnpj: "11444777000161",
      bairro_nome: null,
      logo_url: null,
      cor_marca: "#1f5ca8",
      cor_superficie: "#2f7d3a",
    });

    renderPage();

    await user.click(screen.getByRole("button", { name: /seguir a cor de marca/i }));
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(mockUpdateOrganization).toHaveBeenCalledWith(
      expect.objectContaining({ cor_marca: "#1f5ca8", cor_superficie: undefined }),
    );
  });

  it("salvar a ficha sem reenviar o logo mantem o logo da ONG", async () => {
    const user = userEvent.setup();
    mockUsePermissions.mockReturnValue({ can: () => true });
    mockUseQuery.mockReturnValue({
      _id: "settings1",
      razao_social: "ONG OOPA",
      cnpj: "11444777000161",
      bairro_nome: null,
      logo_url: "https://storage.local/logo.png",
      logo_storage_id: "storage1",
      cor_marca: null,
    });

    renderPage();

    await user.type(screen.getByLabelText(/telefone/i), "53999990000");
    await user.click(screen.getByRole("button", { name: /salvar dados da ong/i }));

    expect(mockUpdateOrganization).toHaveBeenCalledWith(
      expect.objectContaining({ logo_storage_id: "storage1" }),
    );
  });

  it("exibe botão de voltar para configurações e botão de cancelar", () => {
    mockUsePermissions.mockReturnValue({ can: () => true });
    renderPage();

    const backButton = screen.getByRole("link", { name: /voltar para configurações/i });
    expect(backButton).toBeInTheDocument();
    expect(backButton).toHaveAttribute("href", "/settings");

    const cancelButton = screen.getByRole("link", { name: /cancelar/i });
    expect(cancelButton).toBeInTheDocument();
    expect(cancelButton).toHaveAttribute("href", "/settings");
  });
});
