import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getFunctionName } from "convex/server";

import { PermissionTemplatesPage } from "./PermissionTemplatesPage";
import { createEmptyModuleMap } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  can: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can }),
}));
vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]): unknown => mocks.query(...args),
  useMutation: (ref: Parameters<typeof getFunctionName>[0]) =>
    getFunctionName(ref) === "permissionTemplates:create" ? mocks.create : mocks.update,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockReturnValue(true);
  mocks.query.mockReturnValue([]);
  mocks.create.mockResolvedValue("template-new");
  mocks.update.mockResolvedValue(null);
});

test("cria modelo usando as permissões do catálogo", async () => {
  const user = userEvent.setup();
  render(<PermissionTemplatesPage />);
  await user.type(screen.getByLabelText("Nome"), "Voluntário");
  await user.type(screen.getByLabelText("Descrição"), "Equipe de campo");
  await user.click(screen.getByRole("button", { name: "Criar modelo" }));
  expect(mocks.create).toHaveBeenCalledWith({
    nome: "Voluntário",
    descricao: "Equipe de campo",
    permissions: [],
  });
  expect(screen.getByLabelText("Nome")).toHaveValue("");
});

test("edita modelo existente preservando as permissões selecionadas", async () => {
  const user = userEvent.setup();
  mocks.query.mockReturnValue([
    {
      _id: "template-a",
      nome: "Voluntário",
      descricao: "Equipe",
      ativo: true,
      moduleMap: { ...createEmptyModuleMap(), dogs: "read" },
    },
  ]);
  render(<PermissionTemplatesPage />);
  await user.click(screen.getByRole("button", { name: "Editar" }));
  await user.clear(screen.getByLabelText("Nome"));
  await user.type(screen.getByLabelText("Nome"), "Leitor de animais");
  await user.click(screen.getByRole("button", { name: "Atualizar modelo" }));
  expect(mocks.update).toHaveBeenCalledWith({
    templateId: "template-a",
    nome: "Leitor de animais",
    descricao: "Equipe",
    permissions: ["dogs.read"],
  });
  expect(mocks.create).not.toHaveBeenCalled();
});

test("nega acesso a quem não pode gerenciar modelos", () => {
  mocks.can.mockReturnValue(false);
  render(<PermissionTemplatesPage />);
  expect(screen.getByText("Permissão negada")).toBeInTheDocument();
  expect(mocks.query).toHaveBeenCalledWith(expect.anything(), "skip");
});
