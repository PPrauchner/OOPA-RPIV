import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConvexError } from "convex/values";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { TeamUserPage } from "@/app/pages/TeamUserPage";

const mockUsePermissions = vi.fn();
const mockUseQuery = vi.fn();
const mockDeactivate = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery_experimental: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
  useMutation: (): typeof mockDeactivate => mockDeactivate,
}));

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/team/user1"]}>
      <Routes>
        <Route element={<TeamUserPage />} path="/team/:userId" />
        <Route element={<p>Lista da equipe</p>} path="/team" />
      </Routes>
    </MemoryRouter>,
  );
}

const carla = {
  _id: "user1",
  nome: "Carla Agente",
  email: "carla@ong.local",
  telefone: "53 99999-0000",
  organizacao: "Prefeitura",
  ativo: true,
  permissions: [],
  moduleMap: null,
  criado_em: 0,
  veterinario: false,
  receber_alertas_resgate: true,
};

describe("TeamUserPage", () => {
  beforeEach(() => {
    mockDeactivate.mockReset().mockResolvedValue(null);
    mockUsePermissions.mockReturnValue({
      can: (permission: string) => permission === "users.deactivate",
      canAny: () => true,
      user: { _id: "admin" },
    });
  });

  it("mostra acesso negado sem permissão de equipe", () => {
    mockUsePermissions.mockReturnValue({ can: () => false, canAny: () => false, user: null });
    mockUseQuery.mockReturnValue({ status: "pending" });

    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  });

  it("mostra o carregamento enquanto a ficha não chega", () => {
    mockUseQuery.mockReturnValue({ status: "pending" });

    renderPage();

    expect(screen.getByText("Carregando...")).toBeInTheDocument();
  });

  it("ficha fora desta ONG vira membro não encontrado, sem dizer por quê", () => {
    mockUseQuery.mockReturnValue({
      status: "error",
      error: new ConvexError({ code: "NOT_FOUND", message: "Usuário não encontrado." }),
    });

    renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("Membro não encontrado");
  });

  it("falha de carregamento não se passa por membro não encontrado", () => {
    mockUseQuery.mockReturnValue({ status: "error", error: new Error("Network error") });

    renderPage();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Não foi possível carregar a ficha");
    expect(alert).not.toHaveTextContent("Membro não encontrado");
  });

  it("rotula a afiliação da conta como instituição, não como a ONG do vínculo", () => {
    mockUseQuery.mockReturnValue({ status: "success", data: carla });

    renderPage();

    expect(screen.getByText("Instituição:")).toBeInTheDocument();
    expect(screen.getByText("Prefeitura")).toBeInTheDocument();
    expect(screen.queryByText("Organização:")).not.toBeInTheDocument();
  });

  it("nome e telefone são da conta e não se editam aqui", () => {
    mockUseQuery.mockReturnValue({ status: "success", data: carla });

    renderPage();

    expect(screen.getByText("53 99999-0000")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText(/nome e telefone são da conta/i)).toBeInTheDocument();
  });

  it("desativa o vínculo avisando que a conta continua", async () => {
    const user = userEvent.setup();
    mockUseQuery.mockReturnValue({ status: "success", data: carla });

    renderPage();

    await user.click(screen.getByRole("button", { name: "Desativar vínculo" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/a conta da pessoa continua/i);
    await user.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(mockDeactivate).toHaveBeenCalledWith({ userId: "user1" });
    expect(await screen.findByText("Lista da equipe")).toBeInTheDocument();
  });
});
