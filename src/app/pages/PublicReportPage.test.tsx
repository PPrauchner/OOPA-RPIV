import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getFunctionName } from "convex/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { PublicReportPage } from "@/app/pages/PublicReportPage";

type PortalStatusResult =
  | { status: "active"; nome: string; nome_exibido: string }
  | { status: "suspended"; nome: string; nome_exibido: string }
  | { status: "not_found" }
  | undefined;

let portalStatusResult: PortalStatusResult = {
  status: "active",
  nome: "ONG OPAA",
  nome_exibido: "OPAA",
};
let bairrosResult: Array<{ _id: string; nome: string }> | undefined = [
  { _id: "bairro1", nome: "Centro" },
];

const mockCreateReport = vi.fn();

vi.mock("convex/react", () => ({
  useQuery: (reference: Parameters<typeof getFunctionName>[0]) => {
    const name = getFunctionName(reference);
    if (name.includes("portalStatus")) {
      return portalStatusResult;
    }
    if (name.includes("listPublicOptions")) {
      return bairrosResult;
    }
    return undefined;
  },
  useMutation: () => mockCreateReport,
}));

function renderPage(slug = "opaa") {
  return render(
    <MemoryRouter initialEntries={[`/o/${slug}/denuncia`]}>
      <Routes>
        <Route element={<PublicReportPage />} path="/o/:slug/denuncia" />
        <Route element={<div>Confirmação</div>} path="/o/:slug/denuncia/:id/confirmacao" />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PublicReportPage", () => {
  beforeEach(() => {
    mockCreateReport.mockReset().mockResolvedValue("report1");
    portalStatusResult = {
      status: "active",
      nome: "ONG OPAA",
      nome_exibido: "OPAA",
    };
    bairrosResult = [{ _id: "bairro1", nome: "Centro" }];
  });

  it("permite denúncia anônima com apenas tipo e descrição, enviando o slug da ONG", async () => {
    const user = userEvent.setup();

    renderPage("opaa");

    expect(
      screen.getByRole("heading", { name: /denúncia de maus-tratos ou abandono/i }),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/o que você viu/i),
      "Cão amarrado sem água há dias.",
    );
    await user.click(screen.getByRole("button", { name: /enviar denúncia/i }));

    expect(mockCreateReport).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "opaa",
        descricao: "Cão amarrado sem água há dias.",
        nome_denunciante: undefined,
        contato: undefined,
        photo_storage_ids: [],
      }),
    );
  });

  it("bloqueia envio sem descrição", () => {
    renderPage("opaa");

    expect(screen.getByRole("button", { name: /enviar denúncia/i })).toBeDisabled();
    expect(mockCreateReport).not.toHaveBeenCalled();
  });

  it("envia o tipo escolhido nos cartões de tipo de denúncia", async () => {
    const user = userEvent.setup();

    renderPage("opaa");

    await user.click(screen.getByRole("radio", { name: /abandono/i }));
    await user.type(screen.getByLabelText(/o que você viu/i), "Cadela abandonada na praça.");
    await user.click(screen.getByRole("button", { name: /enviar denúncia/i }));

    expect(mockCreateReport).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "opaa",
        tipo_denuncia: "abandono",
      }),
    );
  });

  it("exibe mensagem de organização não encontrada e nunca exibe o formulário quando o slug é inexistente ou inválido", () => {
    portalStatusResult = { status: "not_found" };

    renderPage("slug-inexistente");

    expect(
      screen.getByRole("heading", { name: /organização não encontrada/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/o endereço acessado não corresponde a nenhuma organização cadastrada/i),
    ).toBeInTheDocument();

    // O formulário nunca é renderizado
    expect(
      screen.queryByRole("heading", { name: /denúncia de maus-tratos ou abandono/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enviar denúncia/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/o que você viu/i)).not.toBeInTheDocument();
  });

  it("exibe aviso de canal temporariamente indisponível e nunca exibe o formulário quando a ONG está suspensa", () => {
    portalStatusResult = {
      status: "suspended",
      nome: "ONG Amigos dos Animais",
      nome_exibido: "Amigos dos Animais",
    };

    renderPage("amigos-animais");

    expect(
      screen.getByRole("heading", { name: /canal temporariamente indisponível/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/amigos dos animais/i)).toBeInTheDocument();
    expect(screen.getByText(/190/)).toBeInTheDocument();

    // O formulário nunca é renderizado
    expect(
      screen.queryByRole("heading", { name: /denúncia de maus-tratos ou abandono/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enviar denúncia/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/o que você viu/i)).not.toBeInTheDocument();
  });

  it("exibe estado de carregamento enquanto o status do portal carrega", () => {
    portalStatusResult = undefined;

    renderPage("opaa");

    expect(screen.getByText(/carregando/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /denúncia de maus-tratos ou abandono/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enviar denúncia/i })).not.toBeInTheDocument();
  });
});

