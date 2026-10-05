import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { getFunctionName } from "convex/server";
import { useLocation } from "react-router-dom";

import { OrganizationSwitcher } from "@/components/OrganizationSwitcher";
import { renderWithProviders } from "@/test/render";

type QueryReference = Parameters<typeof getFunctionName>[0];

const mockUseQuery = vi.fn<(reference: QueryReference) => unknown>();
const mockSetActiveOrganization = vi.fn();
const mockUseCurrentUser = vi.fn(() => ({ isAuthenticated: true }));

// Como o Convex: query pulada não roda e devolve `undefined`.
vi.mock("convex/react", () => ({
  useQuery: (reference: QueryReference, args: unknown) =>
    args === "skip" ? undefined : mockUseQuery(reference),
  useMutation: () => mockSetActiveOrganization,
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => mockUseCurrentUser(),
}));

const PRIMEIRA = { _id: "org_1", nome: "ONG Primeira", slug: "primeira" };
const SEGUNDA = { _id: "org_2", nome: "ONG Segunda", slug: "segunda" };

/** Sonda da rota: a troca de ONG tem de sair da URL da ONG anterior. */
function RotaAtual() {
  const { pathname } = useLocation();

  return <p>rota: {pathname}</p>;
}

function renderSwitcher(
  organizations: typeof PRIMEIRA[] | undefined,
  ativa: typeof PRIMEIRA | null = PRIMEIRA,
) {
  mockUseQuery.mockImplementation((reference) =>
    getFunctionName(reference).includes("myOrganizations") ? organizations : ativa,
  );

  return renderWithProviders(
    <>
      <OrganizationSwitcher />
      <RotaAtual />
    </>,
    { route: "/dogs/dog_da_ong_anterior" },
  );
}

beforeEach(() => {
  mockUseQuery.mockReset();
  mockUseCurrentUser.mockReturnValue({ isAuthenticated: true });
  mockSetActiveOrganization.mockReset();
  mockSetActiveOrganization.mockResolvedValue(null);
});

describe("OrganizationSwitcher", () => {
  it("não mostra seletor nenhum para quem tem um vínculo só", () => {
    renderSwitcher([PRIMEIRA]);

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("sem conta resolvida, não chama as queries nem mostra o seletor", () => {
    // `me` devolve null para conta desativada: isAuthenticated fica false.
    mockUseCurrentUser.mockReturnValue({ isAuthenticated: false });
    renderSwitcher([PRIMEIRA, SEGUNDA]);

    expect(mockUseQuery).not.toHaveBeenCalled();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("não mostra nada enquanto a lista não chegou", () => {
    renderSwitcher(undefined);

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("lista os vínculos a partir de dois, com a ONG ativa selecionada", () => {
    renderSwitcher([PRIMEIRA, SEGUNDA], SEGUNDA);

    const seletor = screen.getByRole("combobox", { name: /organização ativa/i });
    expect(
      within(seletor)
        .getAllByRole("option")
        .map((opcao) => opcao.textContent),
    ).toEqual(["ONG Primeira", "ONG Segunda"]);
    expect(seletor).toHaveValue("org_2");
  });

  it("trocar de ONG chama a mutation com a organização escolhida", async () => {
    renderSwitcher([PRIMEIRA, SEGUNDA]);

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: /organização ativa/i }),
      "org_2",
    );

    expect(mockSetActiveOrganization).toHaveBeenCalledWith({ organizationId: "org_2" });
  });

  it("volta para o início ao trocar, em vez de ficar na rota da ONG anterior", async () => {
    renderSwitcher([PRIMEIRA, SEGUNDA]);

    expect(screen.getByText("rota: /dogs/dog_da_ong_anterior")).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: /organização ativa/i }),
      "org_2",
    );

    expect(screen.getByText("rota: /")).toBeInTheDocument();
  });

  it("mostra o erro quando a troca é recusada, e não sai da rota", async () => {
    mockSetActiveOrganization.mockRejectedValue(new Error("Organização não encontrada."));
    renderSwitcher([PRIMEIRA, SEGUNDA]);

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: /organização ativa/i }),
      "org_2",
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Organização não encontrada.",
    );
    expect(screen.getByText("rota: /dogs/dog_da_ong_anterior")).toBeInTheDocument();
  });
});
