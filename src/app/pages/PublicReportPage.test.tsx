import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { PublicReportPage } from "@/app/pages/PublicReportPage";

const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();
const mockCreateReport = vi.fn();

vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]): ReturnType<typeof mockUseQuery> => mockUseQuery(...args),
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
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
    mockUseQuery.mockReturnValue([{ _id: "bairro1", nome: "Centro" }]);
    mockUseMutation.mockReturnValue(mockCreateReport);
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
});
