import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DogFormPage } from "@/app/pages/DogFormPage";
import { Microchip } from "../../../convex/domain/valueObjects";

const mockUsePermissions = vi.fn();
const mockUseMutation = vi.fn();
const mockUseQuery = vi.fn();
const mockCreateDog = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: (): ReturnType<typeof mockUsePermissions> => mockUsePermissions(),
}));

vi.mock("convex/react", () => ({
  useMutation: (): ReturnType<typeof mockUseMutation> => mockUseMutation(),
  useQuery: (): ReturnType<typeof mockUseQuery> => mockUseQuery(),
}));

function renderPage(route = "/dogs/new") {
  const router = createMemoryRouter(
    [
      { path: "/dogs/new", element: <DogFormPage /> },
      { path: "/dogs/:dogId/edit", element: <DogFormPage /> },
      { path: "/dogs/:dogId", element: <div>Detalhe do Animal</div> },
    ],
    { initialEntries: [route] },
  );
  return render(<RouterProvider router={router} />);
}

describe("DogFormPage - Integração com Value Object Microchip", () => {
  const user = userEvent.setup();

  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateDog.mockReset().mockResolvedValue("dog123");
    mockUseMutation.mockReturnValue(mockCreateDog);
    mockUsePermissions.mockReturnValue({
      can: (perm: string) => perm === "dogs.create" || perm === "dogs.edit",
    });
    mockUseQuery.mockImplementation(() => undefined);
  });

  it("exibe mensagem de erro do objeto de valor Microchip quando inválido e limpa quando válido", async () => {
    renderPage();

    const microchipInput = screen.getByLabelText(/Microchip/i);

    // Digita microchip com menos de 15 dígitos
    await user.type(microchipInput, "123456");
    expect(screen.getByText(Microchip.MESSAGE)).toBeInTheDocument();

    // Completa para os 15 dígitos
    await user.clear(microchipInput);
    await user.type(microchipInput, "123456789012345");
    expect(screen.queryByText(Microchip.MESSAGE)).not.toBeInTheDocument();
  });
});
