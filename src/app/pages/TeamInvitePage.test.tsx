import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { TeamInvitePage } from "@/app/pages/TeamInvitePage";

const mockUsePermissions = vi.fn();
const mockInvite = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery: () => [],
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
});
