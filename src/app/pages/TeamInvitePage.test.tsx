import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { TeamInvitePage } from "@/app/pages/TeamInvitePage";
import { moduleMapToPermissions } from "@/lib/permission-map";
import { createEmptyModuleMap } from "@/lib/permissions";

const mockUsePermissions = vi.fn();
const mockInvite = vi.fn();
const mockUseQuery = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
  useAction: (): typeof mockInvite => mockInvite,
}));

function renderPage() {
  render(
    <MemoryRouter>
      <TeamInvitePage />
    </MemoryRouter>,
  );
}

describe("TeamInvitePage", () => {
  beforeEach(() => {
    mockInvite.mockReset().mockResolvedValue(null);
    mockUseQuery.mockReset().mockReturnValue([]);
    mockUsePermissions.mockReturnValue({ can: () => true });
  });

  it("mostra acesso negado sem users.invite", () => {
    mockUsePermissions.mockReturnValue({ can: () => false });
    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  });

  it("orienta a editar permissões de quem já está na equipe pela ficha", () => {
    renderPage();

    // O convite a quem já está na equipe não muda nada, e a resposta não pode
    // dizer isso. A orientação vale para qualquer e-mail, antes de digitá-lo.
    expect(
      screen.getByText(/permissões de quem já está na equipe se editam na ficha/i),
    ).toBeInTheDocument();
  });

  it("a orientação não muda com o e-mail digitado", async () => {
    const user = userEvent.setup();
    renderPage();
    const antes = screen.getByText(/já está na equipe/i).textContent;

    await user.type(screen.getByLabelText("Email"), "alguem@ong.local");

    expect(screen.getByText(/já está na equipe/i).textContent).toBe(antes);
    expect(antes).not.toContain("alguem@ong.local");
  });

  it("aplica um modelo, permite ajustes e envia as permissões finais", async () => {
    const user = userEvent.setup();
    const moduleMap = { ...createEmptyModuleMap(), dogs: "read" as const };
    const templateId = "template-cuidador";
    mockUseQuery.mockReturnValue([
      {
        _id: templateId,
        nome: "Cuidador",
        descricao: "Cuidados diários",
        moduleMap,
      },
    ]);
    renderPage();

    await user.type(screen.getByLabelText("Nome"), "Nova Cuidadora");
    await user.type(screen.getByLabelText("Email"), "cuidadora@ong.local");
    await user.selectOptions(screen.getByLabelText("Modelo de permissão"), templateId);

    await user.click(screen.getAllByRole("button", { name: "Gestão" })[0]);
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    const adjustedModuleMap = { ...moduleMap, dogs: "manage" as const };
    await waitFor(() =>
      expect(mockInvite).toHaveBeenCalledWith({
        nome: "Nova Cuidadora",
        email: "cuidadora@ong.local",
        organizacao: "ONG OOPA",
        telefone: undefined,
        permissionTemplateId: templateId,
        permissions: moduleMapToPermissions(adjustedModuleMap),
      }),
    );
  });

  it("exibe mensagem do objeto de valor Email ao submeter email com formato invalido", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Nome"), "Pessoa Teste");
    await user.type(screen.getByLabelText("Email"), "email-invalido");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(screen.getByText("Email inválido.")).toBeInTheDocument();
    expect(mockInvite).not.toHaveBeenCalled();
  });

  it("exibe mensagem do objeto de valor Phone ao submeter telefone com formato invalido", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Nome"), "Pessoa Teste");
    await user.type(screen.getByLabelText("Email"), "teste@ong.local");
    await user.type(screen.getByLabelText("Telefone"), "123");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(screen.getByText("Telefone deve ter 10 ou 11 dígitos.")).toBeInTheDocument();
    expect(mockInvite).not.toHaveBeenCalled();
  });
});
