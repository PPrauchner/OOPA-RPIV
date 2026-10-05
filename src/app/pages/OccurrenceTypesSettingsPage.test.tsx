import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { OccurrenceTypesSettingsPage } from "@/app/pages/OccurrenceTypesSettingsPage";

const mockUsePermissions = vi.fn();
const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();
const mockCreateType = vi.fn();
const mockUpdateType = vi.fn();
const mockSetActive = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
}));

const CASTRACAO = {
  _id: "type1",
  nome: "Castração",
  categoria: "clinica",
  requer_foto: false,
  gravidade_padrao: "baixa",
  ativo: true,
  criado_em: Date.UTC(2024, 5, 10),
  atualizado_em: undefined,
  required_permission: "occurrences.create_clinica",
};

const RETIFICACAO = {
  ...CASTRACAO,
  _id: "type2",
  nome: "Correção/Retificação",
  categoria: "outro",
  gravidade_padrao: "info",
  required_permission: "occurrences.create_outro",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <OccurrenceTypesSettingsPage />
    </MemoryRouter>,
  );
}

describe("OccurrenceTypesSettingsPage", () => {
  beforeEach(() => {
    mockCreateType.mockReset().mockResolvedValue("type3");
    mockUpdateType.mockReset().mockResolvedValue(null);
    mockSetActive.mockReset().mockResolvedValue(null);
    // Mesma ordem dos useMutation na página: create, update, setActive.
    let call = 0;
    mockUseMutation.mockImplementation(() => {
      call += 1;
      const index = call % 3;
      if (index === 1) return mockCreateType;
      if (index === 2) return mockUpdateType;
      return mockSetActive;
    });
    mockUseQuery.mockReturnValue([CASTRACAO, RETIFICACAO]);
    mockUsePermissions.mockReturnValue({ can: () => true });
  });

  it("mostra acesso negado sem occurrence_types.manage", () => {
    mockUsePermissions.mockReturnValue({ can: () => false });
    renderPage();

    expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  });

  it("edita um tipo existente", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Editar Castração" }));
    expect(screen.getByRole("heading", { name: "Editar tipo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Castração");

    await user.clear(screen.getByLabelText("Nome"));
    await user.type(screen.getByLabelText("Nome"), "Castração em mutirão");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(mockUpdateType).toHaveBeenCalledWith({
      occurrenceTypeId: "type1",
      nome: "Castração em mutirão",
      categoria: "clinica",
      requer_foto: false,
      gravidade_padrao: "baixa",
    });
    expect(mockCreateType).not.toHaveBeenCalled();
    // Depois de salvar, o formulário volta a ser de criação.
    expect(screen.getByRole("heading", { name: "Novo tipo" })).toBeInTheDocument();
  });

  it("cancelar a edição volta ao formulário de criação sem salvar", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Editar Castração" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.getByRole("heading", { name: "Novo tipo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("");
    expect(mockUpdateType).not.toHaveBeenCalled();
  });

  it("não oferece editar o tipo de retificação", () => {
    renderPage();

    expect(
      screen.queryByRole("button", { name: "Editar Correção/Retificação" }),
    ).not.toBeInTheDocument();
  });

  it("desativa um tipo", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByRole("button", { name: "Desativar" })[0]);
    expect(mockSetActive).toHaveBeenCalledWith({ occurrenceTypeId: "type1", ativo: false });
  });
});
