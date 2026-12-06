import { describe, expect, it } from "vitest";

import {
  Address,
  BrandColor,
  Cep,
  Cnpj,
  Cpf,
  Email,
  Microchip,
  Phone,
  Rg,
  Slug,
} from "../../../domain/valueObjects/index";

describe("Value Objects - Animal", () => {
  describe("Microchip", () => {
    const validMicrochip = "123456789012345";

    it("mantém a mensagem de formato que o backend e o formulário já usavam", () => {
      expect(Microchip.MESSAGE).toBe(
        "Microchip deve ter exatamente 15 dígitos numéricos.",
      );
    });

    it("validate devolve null para 15 dígitos e a mensagem para menos", () => {
      expect(Microchip.validate(validMicrochip)).toBeNull();
      expect(Microchip.validate("123")).toBe(Microchip.MESSAGE);
    });

    it("create lança a mesma mensagem que validate devolve", () => {
      expect(() => Microchip.create("123")).toThrow(Microchip.validate("123") ?? "");
    });

    it("isValid concorda com validate", () => {
      expect(Microchip.isValid(validMicrochip)).toBe(true);
      expect(Microchip.isValid("123")).toBe(false);
      expect(Microchip.isValid("1234567890123456")).toBe(false);
    });

    it("guarda só os dígitos, ignorando a máscara de digitação", () => {
      expect(Microchip.create("123 456 789 012 345").value).toBe(validMicrochip);
    });

    it("equals distingue microchips diferentes", () => {
      const a = Microchip.create(validMicrochip);
      expect(a.equals(Microchip.create("123 456 789 012 345"))).toBe(true);
      expect(a.equals(Microchip.create("999888777666555"))).toBe(false);
      expect(a.equals(undefined)).toBe(false);
    });
  });
});

describe("Value Objects - Pessoa e Contato", () => {
  describe("Cpf", () => {
    const validCpf = "52998224725";
    const formattedValidCpf = "529.982.247-25";

    it("cria e normaliza CPF válido", () => {
      const cpf = Cpf.create(formattedValidCpf);
      expect(cpf.value).toBe(validCpf);
      expect(cpf.formatted()).toBe(formattedValidCpf);
    });

    it("validate devolve null para CPF válido", () => {
      expect(Cpf.validate(formattedValidCpf)).toBeNull();
      expect(Cpf.validate(validCpf)).toBeNull();
    });

    it("recusa dígitos verificadores inválidos", () => {
      expect(Cpf.validate("52998224726")).toBe(Cpf.MESSAGE);
      expect(() => Cpf.create("52998224726")).toThrow(Cpf.MESSAGE);
    });

    it("recusa CPFs com todos os dígitos iguais", () => {
      expect(Cpf.validate("111.111.111-11")).toBe(Cpf.MESSAGE);
      expect(() => Cpf.create("11111111111")).toThrow(Cpf.MESSAGE);
    });

    it("recusa tamanho diferente de 11 dígitos", () => {
      expect(Cpf.validate("1234567890")).toBe(Cpf.MESSAGE);
      expect(Cpf.validate("123456789012")).toBe(Cpf.MESSAGE);
    });

    it("compara igualdade por valor normalizado", () => {
      const a = Cpf.create("529.982.247-25");
      const b = Cpf.create("52998224725");
      const c = Cpf.create("11144477735"); // CPF válido diferente

      expect(a.equals(b)).toBe(true);
      expect(a.equals(c)).toBe(false);
      expect(a.equals(null)).toBe(false);
    });
  });

  describe("Rg", () => {
    it("aceita e normaliza RG de 5 a 9 caracteres", () => {
      const rg5 = Rg.create("12345");
      expect(rg5.value).toBe("12345");

      const rg9 = Rg.create("12.345.678-9");
      expect(rg9.value).toBe("123456789");
      expect(rg9.formatted()).toBe("12.345.678-9");
    });

    it("aceita RG com dígito verificador X", () => {
      const rgX = Rg.create("12.345.678-x");
      expect(rgX.value).toBe("12345678X");
      expect(rgX.formatted()).toBe("12.345.678-X");
    });

    it("recusa RG com menos de 5 ou mais de 9 caracteres", () => {
      expect(Rg.validate("1234")).toBe(Rg.MESSAGE);
      expect(Rg.validate("1234567890")).toBe(Rg.MESSAGE);
      expect(() => Rg.create("1234")).toThrow(Rg.MESSAGE);
    });

    it("compara igualdade estrutural", () => {
      const a = Rg.create("12.345.678-9");
      const b = Rg.create("123456789");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Phone", () => {
    it("aceita telefone de 10 dígitos (fixo)", () => {
      const phone = Phone.create("(51) 3333-4444");
      expect(phone.value).toBe("5133334444");
      expect(phone.formatted()).toBe("(51) 3333-4444");
    });

    it("aceita telefone de 11 dígitos (celular)", () => {
      const phone = Phone.create("(51) 98888-7777");
      expect(phone.value).toBe("51988887777");
      expect(phone.formatted()).toBe("(51) 98888-7777");
    });

    it("recusa números com menos de 10 ou mais de 11 dígitos", () => {
      expect(Phone.validate("519999999")).toBe(Phone.MESSAGE);
      expect(Phone.validate("519999999999")).toBe(Phone.MESSAGE);
      expect(() => Phone.create("123")).toThrow(Phone.MESSAGE);
    });

    it("compara igualdade", () => {
      const a = Phone.create("51988887777");
      const b = Phone.create("(51) 98888-7777");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Email", () => {
    it("normaliza email para minúsculas e remove espaços", () => {
      const email = Email.create("  Tutor@Exemplo.COM  ");
      expect(email.value).toBe("tutor@exemplo.com");
      expect(email.formatted()).toBe("tutor@exemplo.com");
    });

    it("recusa email sem @ ou sem domínio", () => {
      expect(Email.validate("invalido")).toBe(Email.MESSAGE);
      expect(Email.validate("invalido@")).toBe(Email.MESSAGE);
      expect(Email.validate("@dominio.com")).toBe(Email.MESSAGE);
      expect(Email.validate("invalido@dominio")).toBe(Email.MESSAGE);
      expect(() => Email.create("invalido")).toThrow(Email.MESSAGE);
    });

    it("compara igualdade", () => {
      const a = Email.create("test@domain.com");
      const b = Email.create("TEST@domain.com");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Cep", () => {
    it("aceita CEP de 8 dígitos e formata corretamente", () => {
      const cep = Cep.create("90000-000");
      expect(cep.value).toBe("90000000");
      expect(cep.formatted()).toBe("90000-000");
    });

    it("recusa CEP com tamanho diferente de 8 dígitos", () => {
      expect(Cep.validate("9000-000")).toBe(Cep.MESSAGE);
      expect(Cep.validate("900000000")).toBe(Cep.MESSAGE);
      expect(() => Cep.create("9000000")).toThrow(Cep.MESSAGE);
    });

    it("compara igualdade", () => {
      const a = Cep.create("90000-000");
      const b = Cep.create("90000000");
      expect(a.equals(b)).toBe(true);
    });
  });

  describe("Address", () => {
    it("cria endereço vazio quando nenhum dado é fornecido", () => {
      const addr = Address.create();
      expect(addr.logradouro).toBeUndefined();
      expect(addr.cep).toBeUndefined();
      expect(addr.formatted()).toBe("");
      expect(addr.toFlatFields()).toEqual({
        endereco_logradouro: undefined,
        endereco_numero: undefined,
        endereco_complemento: undefined,
        endereco_cep: undefined,
      });
    });

    it("cria endereço completo com conversão e formatação", () => {
      const addr = Address.create({
        logradouro: "Rua das Flores",
        numero: "123",
        complemento: "Apto 4",
        cep: "90000-000",
      });

      expect(addr.logradouro).toBe("Rua das Flores");
      expect(addr.numero).toBe("123");
      expect(addr.complemento).toBe("Apto 4");
      expect(addr.cep?.value).toBe("90000000");
      expect(addr.formatted()).toBe("Rua das Flores, 123 - Apto 4 - CEP 90000-000");

      expect(addr.toFlatFields()).toEqual({
        endereco_logradouro: "Rua das Flores",
        endereco_numero: "123",
        endereco_complemento: "Apto 4",
        endereco_cep: "90000000",
      });
    });

    it("fromFlatFields reconstroi o endereço exatamente", () => {
      const flat = {
        endereco_logradouro: "Av. Ipiranga",
        endereco_numero: "6681",
        endereco_complemento: "Prédio 32",
        endereco_cep: "90619900",
      };

      const addr = Address.fromFlatFields(flat);
      expect(addr.toFlatFields()).toEqual(flat);
      expect(addr.cep?.formatted()).toBe("90619-900");
    });

    it("recusa CEP inválido ao montar endereço", () => {
      expect(() =>
        Address.create({
          logradouro: "Rua A",
          cep: "123",
        }),
      ).toThrow(Cep.MESSAGE);
    });

    it("compara igualdade de endereços", () => {
      const a = Address.create({ logradouro: "Rua A", numero: "10", cep: "90000-000" });
      const b = Address.create({ logradouro: "Rua A", numero: "10", cep: "90000000" });
      const c = Address.create({ logradouro: "Rua B", numero: "10", cep: "90000000" });

      expect(a.equals(b)).toBe(true);
      expect(a.equals(c)).toBe(false);
    });
  });
});

describe("Value Objects - Organização", () => {
  describe("Cnpj", () => {
    const validCnpj = "11222333000181";
    const formattedValidCnpj = "11.222.333/0001-81";

    it("mantém a mensagem de formato padrão", () => {
      expect(Cnpj.MESSAGE).toBe("CNPJ inválido.");
    });

    it("cria e normaliza CNPJ válido", () => {
      const cnpj = Cnpj.create(formattedValidCnpj);
      expect(cnpj.value).toBe(validCnpj);
      expect(cnpj.formatted()).toBe(formattedValidCnpj);
    });

    it("validate devolve null para CNPJ válido", () => {
      expect(Cnpj.validate(formattedValidCnpj)).toBeNull();
      expect(Cnpj.validate(validCnpj)).toBeNull();
      expect(Cnpj.isValid(formattedValidCnpj)).toBe(true);
    });

    it("recusa dígitos verificadores inválidos", () => {
      expect(Cnpj.validate("11.222.333/0001-82")).toBe(Cnpj.MESSAGE);
      expect(() => Cnpj.create("11.222.333/0001-82")).toThrow(Cnpj.MESSAGE);
      expect(Cnpj.isValid("11.222.333/0001-82")).toBe(false);
    });

    it("recusa CNPJs com todos os dígitos iguais", () => {
      expect(Cnpj.validate("11.111.111/1111-11")).toBe(Cnpj.MESSAGE);
      expect(() => Cnpj.create("00000000000000")).toThrow(Cnpj.MESSAGE);
    });

    it("recusa tamanho diferente de 14 dígitos", () => {
      expect(Cnpj.validate("123")).toBe(Cnpj.MESSAGE);
      expect(Cnpj.validate("1122233300018")).toBe(Cnpj.MESSAGE);
      expect(Cnpj.validate("112223330001811")).toBe(Cnpj.MESSAGE);
    });

    it("compara igualdade por valor normalizado", () => {
      const a = Cnpj.create(formattedValidCnpj);
      const b = Cnpj.create(validCnpj);
      expect(a.equals(b)).toBe(true);
      expect(a.equals(null)).toBe(false);
    });
  });

  describe("Slug", () => {
    it("mantém a mensagem de formato padrão", () => {
      expect(Slug.MESSAGE).toBe(
        "Slug inválido: use de 3 a 40 caracteres com letras minúsculas, números e hífen.",
      );
    });

    it("valida slug de organização válido", () => {
      expect(Slug.validate("oopa")).toBeNull();
      expect(Slug.validate("ong-esperanca-123")).toBeNull();
      expect(Slug.isValid("oopa")).toBe(true);
    });

    it("normaliza slug para minúsculas e remove espaços", () => {
      const slug = Slug.create("  OOPA-123  ");
      expect(slug.value).toBe("oopa-123");
      expect(slug.formatted()).toBe("oopa-123");
    });

    it("recusa slug com menos de 3 caracteres", () => {
      expect(Slug.validate("ab")).toBe(Slug.MESSAGE);
      expect(() => Slug.create("ab")).toThrow(Slug.MESSAGE);
    });

    it("recusa slug iniciando ou terminando com hífen", () => {
      expect(Slug.validate("-inicia-hifen")).toBe(Slug.MESSAGE);
      expect(Slug.validate("termina-hifen-")).toBe(Slug.MESSAGE);
    });

    it("recusa slug com espaços ou caracteres especiais", () => {
      expect(Slug.validate("com espacos")).toBe(Slug.MESSAGE);
      expect(Slug.validate("ong_com_underline")).toBe(Slug.MESSAGE);
    });

    it("compara igualdade estrutural", () => {
      const a = Slug.create("ong-esperanca");
      const b = Slug.create("ONG-ESPERANCA");
      expect(a.equals(b)).toBe(true);
      expect(a.equals(null)).toBe(false);
    });
  });

  describe("BrandColor", () => {
    it("aceita formato hexadecimal válido e normaliza para minúsculas", () => {
      const brand = BrandColor.create("#A8651F");
      expect(brand.value).toBe("#a8651f");
      expect(brand.formatted()).toBe("#a8651f");
      expect(BrandColor.isValid("#a8651f")).toBe(true);
    });

    it("recusa hexadecimais inválidos com mensagem contextual", () => {
      expect(BrandColor.validate("invalido", "brand")).toBe(BrandColor.BRAND_MESSAGE);
      expect(BrandColor.validate("invalido", "surface")).toBe(BrandColor.SURFACE_MESSAGE);
      expect(BrandColor.validate("#fff", "brand")).toBe(BrandColor.BRAND_MESSAGE);
      expect(() => BrandColor.create("#12345", "brand")).toThrow(BrandColor.BRAND_MESSAGE);
    });

    it("compara igualdade", () => {
      const a = BrandColor.create("#1F5CA8", "surface");
      const b = BrandColor.create("#1f5ca8", "surface");
      expect(a.equals(b)).toBe(true);
      expect(a.equals(null)).toBe(false);
    });
  });
});

