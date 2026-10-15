import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IdentifyPage } from "@/app/pages/IdentifyPage";
import { api } from "../../../convex/_generated/api";

const mockUsePermissions = vi.fn();
const mockUseQuery = vi.fn();
const mockUseAction = vi.fn();
const mockUseMutation = vi.fn();
const extrairMicrochip = vi.fn();

vi.mock("@/lib/image-optimization", () => ({
  optimizeImageForOcr: (foto: File): Promise<File> => Promise.resolve(foto),
}));

vi.mock("@/lib/ocr-client", () => ({
  fileToBase64: (): Promise<string> => Promise.resolve("Zm90bw=="),
  normalizeOcrContentType: (): string => "image/png",
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]): ReturnType<typeof mockUseQuery> =>
    mockUseQuery(...args),
  useAction: (): ReturnType<typeof mockUseAction> => mockUseAction(),
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
}));

describe("IdentifyPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePermissions.mockReturnValue({
      can: (permission: string) =>
        permission === "dogs.read" || permission === "dogs.create",
    });
    mockUseQuery.mockReturnValue(undefined);
    extrairMicrochip.mockResolvedValue({
      candidate: "956000013141707",
      confidence: 0.94,
      needsManualReview: true,
    });
    mockUseAction.mockReturnValue(extrairMicrochip);
    mockUseMutation.mockReturnValue(vi.fn());
  });

  it("mostra campo manual e etapa de confirmacao", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <IdentifyPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText(/microchip manual/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/microchip manual/i), "956000013141707");
    await user.click(screen.getByRole("button", { name: /revisar número/i }));

    expect(screen.getByText(/confira o número antes de buscar/i)).toBeInTheDocument();
  });

  it.each([false, true])(
    "aguarda confirmação após OCR com needsManualReview=%s",
    async (needsManualReview) => {
      const user = userEvent.setup();
      extrairMicrochip.mockResolvedValue({
        candidate: "956000013141707",
        confidence: needsManualReview ? 0.6 : 1,
        needsManualReview,
      });
      render(
        <MemoryRouter>
          <IdentifyPage />
        </MemoryRouter>,
      );
      await user.upload(
        screen.getByLabelText(/selecionar foto dos arquivos/i),
        new File(["foto"], "leitor.png", { type: "image/png" }),
      );

      const campo = await screen.findByLabelText(/microchip \(15 dígitos\)/i);
      expect(campo).toHaveValue("956 000 013 141 707");
      expect(extrairMicrochip).toHaveBeenCalledWith({
        imageBase64: "Zm90bw==",
        contentType: "image/png",
      });
      expect(mockUseQuery).toHaveBeenLastCalledWith(api.dogs.findByMicrochip, "skip");

      await user.clear(campo);
      await user.type(campo, "12345678901234");
      expect(
        screen.getByRole("button", { name: /confirmar e buscar/i }),
      ).toBeDisabled();
      expect(mockUseQuery).toHaveBeenLastCalledWith(api.dogs.findByMicrochip, "skip");

      await user.type(campo, "5");
      await user.click(screen.getByRole("button", { name: /confirmar e buscar/i }));
      expect(mockUseQuery).toHaveBeenLastCalledWith(api.dogs.findByMicrochip, {
        microchip: "123456789012345",
        now: expect.any(Number) as number,
      });
    },
  );

  it.each(["222222222222222", "999999999999999"])(
    "mostra a mesma mensagem quando a busca por %s retorna null",
    (microchip) => {
      mockUseQuery.mockReturnValue(null);
      render(
        <MemoryRouter initialEntries={[`/identify?microchip=${microchip}`]}>
          <IdentifyPage />
        </MemoryRouter>,
      );

      expect(screen.getByText("Microchip não encontrado")).toBeInTheDocument();
      expect(
        screen.getByText("Nenhum animal foi encontrado com este microchip."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /cadastrar novo animal/i }),
      ).toHaveAttribute("href", `/dogs/new?microchip=${microchip}`);
    },
  );
});
