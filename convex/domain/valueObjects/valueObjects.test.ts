import { describe, expect, it } from "vitest";

import { Address, BrandColor, Cep, Cnpj, Email, Phone, Slug } from "./index";

const VALID_CNPJ = "11444777000161";

describe("Cnpj", () => {
  it("normaliza para dígitos e formata para exibição", () => {
    const cnpj = Cnpj.create("11.444.777/0001-61");
    expect(cnpj.value).toBe(VALID_CNPJ);
    expect(cnpj.formatted()).toBe("11.444.777/0001-61");
  });

  it("recusa dígito verificador errado, tamanho errado e sequência repetida", () => {
    for (const raw of ["11444777000162", "1144477700016", "11111111111111", ""]) {
      expect(Cnpj.validate(raw)).toBe(Cnpj.MESSAGE);
      expect(() => Cnpj.create(raw)).toThrow(Cnpj.MESSAGE);
    }
  });

  it("compara pelo valor normalizado", () => {
    expect(Cnpj.create(VALID_CNPJ).equals(Cnpj.create("11.444.777/0001-61"))).toBe(true);
  });
});

describe("Slug", () => {
  it("aceita minúsculas, números e hífen, normalizando caixa e espaços", () => {
    expect(Slug.create("  OOPA  ").value).toBe("oopa");
    expect(Slug.validate("ong-esperanca-123")).toBeNull();
  });

  it("recusa curto, longo, hífen nas pontas e caracteres fora da regra", () => {
    for (const raw of ["ab", "a".repeat(41), "-inicia-hifen", "termina-hifen-", "com espacos", ""]) {
      expect(Slug.validate(raw)).toBe(Slug.MESSAGE);
      expect(() => Slug.create(raw)).toThrow(Slug.MESSAGE);
    }
  });

  it("compara pelo valor normalizado", () => {
    expect(Slug.create("OOPA").equals(Slug.create("oopa"))).toBe(true);
  });
});

describe("BrandColor", () => {
  it("normaliza em minúsculas", () => {
    expect(BrandColor.create(" #A8651F ").value).toBe("#a8651f");
  });

  it("recusa o que não é #rrggbb, com a mensagem do campo", () => {
    for (const raw of ["a8651f", "#a865", "#a8651g", "red"]) {
      expect(BrandColor.validate(raw)).toBe(BrandColor.MESSAGES.marca);
      expect(BrandColor.validate(raw, "superficie")).toBe(BrandColor.MESSAGES.superficie);
      expect(() => BrandColor.create(raw, "superficie")).toThrow(BrandColor.MESSAGES.superficie);
    }
  });

  it("compara pelo valor normalizado", () => {
    expect(BrandColor.create("#A8651F").equals(BrandColor.create("#a8651f"))).toBe(true);
  });
});

describe("Phone", () => {
  it("aceita 10 e 11 dígitos e formata", () => {
    expect(Phone.create("(55) 3421-0000").formatted()).toBe("(55) 3421-0000");
    expect(Phone.create("(11) 98888-0001").value).toBe("11988880001");
    expect(Phone.create("11988880001").formatted()).toBe("(11) 98888-0001");
  });

  it("recusa outros tamanhos", () => {
    expect(Phone.validate("123456789")).toBe(Phone.MESSAGE);
    expect(() => Phone.create("123456789012")).toThrow(Phone.MESSAGE);
  });
});

describe("Email", () => {
  it("aceita o formato e compara sem diferenciar maiúsculas", () => {
    expect(Email.validate("admin@ong.local")).toBeNull();
    expect(Email.create("Admin@ONG.local").equals(Email.create("admin@ong.local"))).toBe(true);
  });

  it("recusa sem @ ou sem domínio", () => {
    expect(Email.validate("invalido")).toBe(Email.MESSAGE);
    expect(() => Email.create("a@b")).toThrow(Email.MESSAGE);
  });
});

describe("Cep", () => {
  it("normaliza e formata", () => {
    const cep = Cep.create("01001-000");
    expect(cep.value).toBe("01001000");
    expect(cep.formatted()).toBe("01001-000");
  });

  it("recusa outro tamanho", () => {
    expect(Cep.validate("0100100")).toBe(Cep.MESSAGE);
  });
});

describe("Address", () => {
  it("ida e volta pelos campos planos do banco, sem perda", () => {
    const fields = {
      endereco_logradouro: "Rua A",
      endereco_numero: "10",
      endereco_complemento: "Sala 2",
      endereco_cep: "97540000",
    };
    expect(Address.create(fields).toFields()).toEqual(fields);
  });

  it("aceita endereço vazio e recusa CEP inválido", () => {
    expect(Address.create({}).toFields()).toEqual({
      endereco_logradouro: undefined,
      endereco_numero: undefined,
      endereco_complemento: undefined,
      endereco_cep: undefined,
    });
    expect(() => Address.create({ endereco_cep: "123" })).toThrow(Cep.MESSAGE);
  });
});
