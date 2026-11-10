import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PersonFormPage } from "@/app/pages/PersonFormPage";
import { Cep, Cpf, Email, Phone, Rg } from "../../../convex/domain/valueObjects";

const mockUsePermissions = vi.fn();
const mockUseMutation = vi.fn();
const mockUseQuery = vi.fn();
const mockCreatePerson = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
}));

function renderPage(route = "/people/new") {
  const router = createMemoryRouter(
    [
      { path: "/people/new", element: <PersonFormPage /> },
      { path: "/people/:personId/edit", element: <PersonFormPage /> },
      { path: "/people/:personId", element: <div>Detalhe da Pessoa</div> },
    ],
    { initialEntries: [route] },
  );
  return render(<RouterProvider router={router} />);
}

describe("PersonFormPage - Integração com Value Objects", () => {
  const user = userEvent.setup();

  beforeEach(() => {
    vi.clearAllMocks();
    mockCreatePerson.mockReset().mockResolvedValue("person123");
    mockUseMutation.mockReturnValue(mockCreatePerson);
    mockUsePermissions.mockReturnValue({
      can: (perm: string) => perm === "people.create" || perm === "people.edit",
    });
    // mock queries (bairros e checkDuplicate)
    mockUseQuery.mockImplementation(() => undefined);
  });

  it("exibe mensagem de erro do objeto de valor Cpf quando inválido e limpa quando válido", async () => {
    renderPage();

    const cpfInput = screen.getByLabelText(/CPF/i);

    // Digita CPF com todos os dígitos iguais (inválido)
    await user.type(cpfInput, "11111111111");
    await user.tab();

    expect(screen.getByText(Cpf.MESSAGE)).toBeInTheDocument();

    // Limpa e digita CPF válido
    await user.clear(cpfInput);
    await user.type(cpfInput, "52998224725");
    await user.tab();

    expect(screen.queryByText(Cpf.MESSAGE)).not.toBeInTheDocument();
  });

  it("exibe mensagem de erro do objeto de valor Phone para telefone com formato incorreto", async () => {
    renderPage();

    const phoneInput = screen.getByLabelText(/Telefone/i);

    await user.type(phoneInput, "12345");
    await user.tab();

    expect(screen.getByText(Phone.MESSAGE)).toBeInTheDocument();

    await user.clear(phoneInput);
    await user.type(phoneInput, "51988887777");
    await user.tab();

    expect(screen.queryByText(Phone.MESSAGE)).not.toBeInTheDocument();
  });

  it("exibe mensagem de erro do objeto de valor Email quando o email não tem domínio válido", async () => {
    renderPage();

    const emailInput = screen.getByLabelText(/Email/i);

    await user.type(emailInput, "email-sem-dominio");
    await user.tab();

    expect(screen.getByText(Email.MESSAGE)).toBeInTheDocument();

    await user.clear(emailInput);
    await user.type(emailInput, "valido@exemplo.com");
    await user.tab();

    expect(screen.queryByText(Email.MESSAGE)).not.toBeInTheDocument();
  });

  it("exibe mensagem de erro do objeto de valor Cep quando não tem 8 dígitos", async () => {
    renderPage();

    const cepInput = screen.getByLabelText(/CEP/i);

    await user.type(cepInput, "1234");
    await user.tab();

    expect(screen.getByText(Cep.MESSAGE)).toBeInTheDocument();

    await user.clear(cepInput);
    await user.type(cepInput, "90000000");
    await user.tab();

    expect(screen.queryByText(Cep.MESSAGE)).not.toBeInTheDocument();
  });

  it("exibe mensagem de erro do objeto de valor Rg quando tem menos de 5 caracteres", async () => {
    renderPage();

    const rgInput = screen.getByLabelText(/RG/i);

    await user.type(rgInput, "123");
    await user.tab();

    expect(screen.getByText(Rg.MESSAGE)).toBeInTheDocument();

    await user.clear(rgInput);
    await user.type(rgInput, "12345678X");
    await user.tab();

    expect(screen.queryByText(Rg.MESSAGE)).not.toBeInTheDocument();
  });
});
