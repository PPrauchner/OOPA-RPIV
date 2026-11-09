import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { PersonFormPage } from "@/app/pages/PersonFormPage";

const mockUsePermissions = vi.fn();
const mockUseMutation = vi.fn();
const mockUseQuery = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("@/hooks/useDirtyFormGuard", () => ({
  UNSAVED_CHANGES_MESSAGE: "Você tem alterações não salvas.",
  useDirtyFormGuard: () => ({
    allowNavigation: vi.fn(),
    blocker: { state: "unblocked" },
  }),
}));

vi.mock("convex/react", () => ({
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
}));

describe("PersonFormPage", () => {
  beforeEach(() => {
    mockUsePermissions.mockReturnValue({ can: () => true });
    mockUseMutation.mockReturnValue(vi.fn());
    mockUseQuery.mockReturnValue(undefined);
  });

  it("mostra em tempo real erro de formato usando validação sem lançar", () => {
    render(
      <MemoryRouter>
        <PersonFormPage />
      </MemoryRouter>,
    );

    const cpf = screen.getByLabelText("CPF");
    fireEvent.blur(cpf);
    fireEvent.change(cpf, { target: { value: "12345678901" } });

    expect(screen.getByText("CPF inválido.")).toBeInTheDocument();
    expect(cpf).toHaveAttribute("aria-invalid", "true");
  });

  it("não mostra erro de formato para CPF válido", () => {
    render(
      <MemoryRouter>
        <PersonFormPage />
      </MemoryRouter>,
    );

    const cpf = screen.getByLabelText("CPF");
    fireEvent.blur(cpf);
    fireEvent.change(cpf, { target: { value: "52998224725" } });

    expect(screen.queryByText("CPF inválido.")).not.toBeInTheDocument();
    expect(cpf).not.toHaveAttribute("aria-invalid");
  });
});
