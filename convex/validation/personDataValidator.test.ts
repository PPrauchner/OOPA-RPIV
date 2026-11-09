import { expect, test } from "vitest";

import {
  personDataValidator,
  type PersonValidationDependencies,
  type PersonValidationInput,
} from "./personDataValidator";

function dependencies(calls: string[]): PersonValidationDependencies {
  return {
    isCpfUnique: (cpf, excludedId) => {
      calls.push(`cpf:${cpf ?? "-"}:${excludedId ?? "-"}`);
      return Promise.resolve(true);
    },
    isRgUnique: (rg, excludedId) => {
      calls.push(`rg:${rg ?? "-"}:${excludedId ?? "-"}`);
      return Promise.resolve(true);
    },
    getBairroStatus: (bairroId) => {
      calls.push(`bairro:${bairroId ?? "-"}`);
      return Promise.resolve("active");
    },
  };
}

test("personDataValidator executa nome, valores, CPF, RG e bairro nesta ordem", async () => {
  const calls: string[] = [];
  const input: PersonValidationInput = {
    nome_completo: " Maria ",
    cpf: "529.982.247-25",
    rg: "12.345.678-x",
    bairro_id: "bairro-1",
    excludePersonId: "person-1",
  };

  await personDataValidator(dependencies(calls)).validate(input);

  expect(input.nome_completo).toBe("Maria");
  expect(input.person?.toDocument()).toMatchObject({
    nome_completo: "Maria",
    cpf: "52998224725",
    rg: "12345678X",
  });
  expect(calls).toEqual([
    "cpf:52998224725:person-1",
    "rg:12345678X:person-1",
    "bairro:bairro-1",
  ]);
});

test("personDataValidator rejeita nome vazio antes de executar verificações", async () => {
  const calls: string[] = [];
  const input = { nome_completo: "   " };

  await expect(personDataValidator(dependencies(calls)).validate(input)).rejects.toMatchObject({
    data: { code: "VALIDATION_ERROR", message: "Nome completo obrigatório." },
  });
  expect(calls).toEqual([]);
});

test("personDataValidator rejeita formato inválido antes de verificar unicidade", async () => {
  const calls: string[] = [];
  const input = { nome_completo: "Maria", cpf: "111.111.111-11" };

  await expect(personDataValidator(dependencies(calls)).validate(input)).rejects.toMatchObject({
    data: { code: "VALIDATION_ERROR", message: "CPF inválido." },
  });
  expect(calls).toEqual([]);
});

test("personDataValidator interrompe nos elos de unicidade e bairro", async () => {
  const calls: string[] = [];
  const dependenciesWithCpfConflict: PersonValidationDependencies = {
    ...dependencies(calls),
    isCpfUnique: () => {
      calls.push("cpf");
      return Promise.resolve(false);
    },
  };

  await expect(
    personDataValidator(dependenciesWithCpfConflict).validate({
      nome_completo: "Maria",
      cpf: "52998224725",
      rg: "1234567",
      bairro_id: "bairro-1",
    }),
  ).rejects.toMatchObject({
    data: { code: "CONFLICT", message: "Já existe uma pessoa com este CPF." },
  });
  expect(calls).toEqual(["cpf"]);

  const callsThroughRg: string[] = [];
  const dependenciesWithMissingBairro: PersonValidationDependencies = {
    ...dependencies(callsThroughRg),
    getBairroStatus: () => {
      callsThroughRg.push("bairro");
      return Promise.resolve("missing");
    },
  };

  await expect(
    personDataValidator(dependenciesWithMissingBairro).validate({
      nome_completo: "Maria",
      cpf: "52998224725",
      rg: "1234567",
      bairro_id: "bairro-1",
    }),
  ).rejects.toMatchObject({
    data: { code: "NOT_FOUND", message: "Bairro não encontrado." },
  });
  expect(callsThroughRg).toEqual(["cpf:52998224725:-", "rg:1234567:-", "bairro"]);
});
