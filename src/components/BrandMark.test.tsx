import { render, screen } from "@testing-library/react";

import { BrandMark } from "@/components/BrandMark";

describe("BrandMark", () => {
  it("mostra o nome exibido e o logo da ONG", () => {
    render(
      <BrandMark
        brand={{
          nome_exibido: "ONG Vira-Lata",
          logo_url: "https://storage.local/logo.png",
          cor_marca: "#a8651f",
        }}
      />,
    );

    expect(screen.getByText("ONG Vira-Lata")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "ONG Vira-Lata" })).toHaveAttribute(
      "src",
      "https://storage.local/logo.png",
    );
  });

  it("ONG sem logo mostra o simbolo padrao junto do nome", () => {
    render(<BrandMark brand={{ nome_exibido: "ONG OOPA", logo_url: null, cor_marca: null }} />);

    expect(screen.getByText("ONG OOPA")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("nao mostra nome nenhum enquanto a marca nao resolve", () => {
    render(<BrandMark subtitle="Gestão da ONG" />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("Gestão da ONG")).toBeInTheDocument();
  });
});
