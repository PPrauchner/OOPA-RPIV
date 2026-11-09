import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getFunctionName, type FunctionReference } from "convex/server";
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
  useMutation: (ref: FunctionReference<"mutation">): ReturnType<typeof mockUseMutation> =>
    mockUseMutation(ref),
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
    // Escolhe a mutação pela referência, não pela ordem dos hooks na página.
    const mutations: Record<string, typeof mockCreateType> = {
      "occurrenceTypes:create": mockCreateType,
      "occurrenceTypes:update": mockUpdateType,
      "occurrenceTypes:setActive": mockSetActive,
    };
    mockUseMutation.mockImplementation((ref: FunctionReference<"mutation">) => {
      const mutation = mutations[getFunctionName(ref)];
      if (!mutation) throw new Error(`useMutation inesperado: ${getFunctionName(ref)}`);
      return mutation;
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

  it("tipo usado pelo sistema: edita gravidade, com nome e categoria travados", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Editar Correção/Retificação" }));
    expect(screen.getByLabelText("Nome")).toBeDisabled();
    expect(screen.getByLabelText("Categoria")).toBeDisabled();
    expect(
      screen.getByText("Este tipo é usado pelo sistema: nome e categoria não podem ser alterados."),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Gravidade padrao"), "media");
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(mockUpdateType).toHaveBeenCalledWith({
      occurrenceTypeId: "type2",
      nome: "Correção/Retificação",
      categoria: "outro",
      requer_foto: false,
      gravidade_padrao: "media",
    });
  });

  it("tipo comum continua com nome e categoria editáveis", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Editar Castração" }));
    expect(screen.getByLabelText("Nome")).toBeEnabled();
    expect(screen.getByLabelText("Categoria")).toBeEnabled();
  });

  it("desativa um tipo", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByRole("button", { name: "Desativar" })[0]);
    expect(mockSetActive).toHaveBeenCalledWith({ occurrenceTypeId: "type1", ativo: false });
  });
});
