import {
  formatCep,
  formatCnpj,
  formatCpf,
  formatDate,
  formatDogStatus,
  formatMicrochip,
  formatPhone,
  formatRg,
  formatSeverity,
} from "@/lib/formatters";

describe("formatters", () => {
  it("formata microchip, cpf, telefone, cep, cnpj e rg", () => {
    expect(formatMicrochip("123456789012345")).toBe("123 456 789 012 345");
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
    expect(formatPhone("11988880001")).toBe("(11) 98888-0001");
    expect(formatCep("01001000")).toBe("01001-000");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatRg("123456789")).toBe("12.345.678-9");
  });

  it("devolve valor original ou vazio quando invalido", () => {
    expect(formatMicrochip("")).toBe("");
    expect(formatCpf("")).toBe("");
    expect(formatPhone("")).toBe("");
    expect(formatCep("")).toBe("");
    expect(formatCnpj("")).toBe("");
    expect(formatRg("")).toBe("");
    expect(formatCpf("invalido")).toBe("invalido");
  });

  it("formata status e gravidade", () => {
    expect(formatDogStatus("na_ong")).toBe("Na ONG");
    expect(formatSeverity("alta")).toBe("Alta");
    expect(formatDate(new Date(2026, 5, 10).getTime())).toMatch(/10\/06\/2026/);
  });
});
