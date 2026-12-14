import { defineTestModules } from "../../support/testModules";

import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { Dog } from "../../../domain/entities/Dog";
import { DogRepository } from "../../../repositories/DogRepository";
import schema from "../../../schema";

const modules = defineTestModules(
  import.meta.glob(["../../../**/*.ts", "!../../../tests/**/*.test.ts"]),
);

const createDog = () =>
  Dog.create({
    nome: "Pipoca",
    especie: "cao",
    sexo: "femea",
    porte: "medio",
    status_atual: "na_ong",
    microchip: "123 456 789 012 345",
    castrado: true,
    vacinas_em_dia: true,
  });

describe("DogRepository (convex-test)", () => {
  it("save → findById devolve o animal equivalente com a identidade preenchida", async () => {
    const t = convexTest(schema, modules);
    const dog = createDog();

    await t.run(async (ctx) => {
      const orgId = await ctx.db.insert("organizations", {
        nome: "ONG Amiga",
        cidade: "Pelotas",
        slug: "ong-amiga",
        situacao: "ativa",
        criado_em: Date.now(),
      });
      const userId = await ctx.db.insert("users", {
        nome: "Admin",
        email: "admin@ong.org",
        organizacao: "ONG Amiga",
        ativo: true,
        criado_em: Date.now(),
      });

      const repo = new DogRepository(ctx.db, orgId);
      const dogId = await repo.save(orgId, dog, userId);

      const found = await repo.findById(dogId);
      expect(found).toBeInstanceOf(Dog);
      expect(found?.id).toBe(dogId);
      expect(found?.nome).toBe("Pipoca");
      expect(found?.statusAtual).toBe("na_ong");
      expect(found?.vigenteCustody).toBeUndefined();
    });
  });

  it("save com guarda vigente grava o animal e a guarda na mesma transação", async () => {
    const t = convexTest(schema, modules);
    const dog = createDog();

    await t.run(async (ctx) => {
      const orgId = await ctx.db.insert("organizations", {
        nome: "ONG Amiga",
        cidade: "Pelotas",
        slug: "ong-amiga",
        situacao: "ativa",
        criado_em: Date.now(),
      });
      const userId = await ctx.db.insert("users", {
        nome: "Admin",
        email: "admin@ong.org",
        organizacao: "ONG Amiga",
        ativo: true,
        criado_em: Date.now(),
      });
      const personId = await ctx.db.insert("people", {
        organization_id: orgId,
        nome_completo: "Carlos Silva",
        cpf: "12345678901",
        email: "carlos@gmail.com",
        criado_em: Date.now(),
        criado_por: userId,
      });

      dog.transferCustody(personId, {
        em: 1000,
        tipo: "Adoção",
      });

      const repo = new DogRepository(ctx.db, orgId);
      const dogId = await repo.save(orgId, dog, userId);

      const found = await repo.findById(dogId);
      expect(found?.pessoaAtualId).toBe(personId);
      expect(found?.vigenteCustody).toBeDefined();
      expect(found?.vigenteCustody?.pessoaId).toBe(personId);
      expect(found?.vigenteCustody?.inicio).toBe(1000);
      expect(found?.vigenteCustody?.tipoInicio).toBe("Adoção");
      expect(found?.vigenteCustody?.isVigente()).toBe(true);

      const histories = await repo.listCustodyHistoryByDog(dogId);
      expect(histories).toHaveLength(1);
      expect(histories[0].pessoa_id).toBe(personId);
    });
  });

  it("update grava alterações de guarda fechada e aberta", async () => {
    const t = convexTest(schema, modules);
    const dog = createDog();

    await t.run(async (ctx) => {
      const orgId = await ctx.db.insert("organizations", {
        nome: "ONG Amiga",
        cidade: "Pelotas",
        slug: "ong-amiga",
        situacao: "ativa",
        criado_em: Date.now(),
      });
      const userId = await ctx.db.insert("users", {
        nome: "Admin",
        email: "admin@ong.org",
        organizacao: "ONG Amiga",
        ativo: true,
        criado_em: Date.now(),
      });
      const person1 = await ctx.db.insert("people", {
        organization_id: orgId,
        nome_completo: "Tutor 1",
        cpf: "11111111111",
        criado_em: Date.now(),
        criado_por: userId,
      });
      const person2 = await ctx.db.insert("people", {
        organization_id: orgId,
        nome_completo: "Tutor 2",
        cpf: "22222222222",
        criado_em: Date.now(),
        criado_por: userId,
      });

      const repo = new DogRepository(ctx.db, orgId);
      const dogId = await repo.save(orgId, dog, userId);

      const loaded = await repo.findById(dogId);
      expect(loaded).not.toBeNull();

      loaded!.transferCustody(person1, {
        em: 1000,
        tipo: "Adoção",
      });
      await repo.update(loaded!, userId);

      const afterFirst = await repo.findById(dogId);
      expect(afterFirst?.pessoaAtualId).toBe(person1);
      expect(afterFirst?.vigenteCustody?.pessoaId).toBe(person1);

      afterFirst!.transferCustody(person2, {
        em: 2000,
        tipo: "Transferência de Tutor",
      });
      await repo.update(afterFirst!, userId);

      const afterSecond = await repo.findById(dogId);
      expect(afterSecond?.pessoaAtualId).toBe(person2);
      expect(afterSecond?.vigenteCustody?.pessoaId).toBe(person2);

      const histories = await repo.listCustodyHistoryByDog(dogId);
      expect(histories).toHaveLength(2);
      const closed = histories.find((h) => h.pessoa_id === person1);
      const open = histories.find((h) => h.pessoa_id === person2);
      expect(closed?.fim).toBe(2000);
      expect(closed?.tipo_fim).toBe("Transferência de Tutor");
      expect(open?.fim).toBeUndefined();
    });
  });

  it("carrega sem lançar animal com guardião e sem guarda vigente (R2 - legado)", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      const orgId = await ctx.db.insert("organizations", {
        nome: "ONG Amiga",
        cidade: "Pelotas",
        slug: "ong-amiga",
        situacao: "ativa",
        criado_em: Date.now(),
      });
      const userId = await ctx.db.insert("users", {
        nome: "Admin",
        email: "admin@ong.org",
        organizacao: "ONG Amiga",
        ativo: true,
        criado_em: Date.now(),
      });
      const personId = await ctx.db.insert("people", {
        organization_id: orgId,
        nome_completo: "Tutor Legado",
        cpf: "33333333333",
        criado_em: Date.now(),
        criado_por: userId,
      });

      // Inserção direta simulando estado legado sem histórico
      const dogId = await ctx.db.insert("dogs", {
        organization_id: orgId,
        nome: "Caramelo Legado",
        sexo: "macho",
        porte: "medio",
        status_atual: "na_ong",
        pessoa_atual_id: personId,
        castrado: true,
        vacinas_em_dia: false,
        criado_em: Date.now(),
        criado_por: userId,
      });

      const repo = new DogRepository(ctx.db, orgId);
      const loaded = await repo.findById(dogId);

      expect(loaded).toBeInstanceOf(Dog);
      expect(loaded?.pessoaAtualId).toBe(personId);
      expect(loaded?.vigenteCustody).toBeUndefined();
    });
  });

  it("lança erro se o banco possuir mais de uma guarda vigente para o mesmo cão", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      const orgId = await ctx.db.insert("organizations", {
        nome: "ONG Amiga",
        cidade: "Pelotas",
        slug: "ong-amiga",
        situacao: "ativa",
        criado_em: Date.now(),
      });
      const userId = await ctx.db.insert("users", {
        nome: "Admin",
        email: "admin@ong.org",
        organizacao: "ONG Amiga",
        ativo: true,
        criado_em: Date.now(),
      });
      const person1 = await ctx.db.insert("people", {
        organization_id: orgId,
        nome_completo: "Pessoa 1",
        cpf: "44444444444",
        criado_em: Date.now(),
        criado_por: userId,
      });
      const person2 = await ctx.db.insert("people", {
        organization_id: orgId,
        nome_completo: "Pessoa 2",
        cpf: "55555555555",
        criado_em: Date.now(),
        criado_por: userId,
      });

      const dogId = await ctx.db.insert("dogs", {
        organization_id: orgId,
        nome: "Cão Inconsistente",
        sexo: "macho",
        porte: "pequeno",
        status_atual: "adotado",
        pessoa_atual_id: person1,
        castrado: false,
        vacinas_em_dia: false,
        criado_em: Date.now(),
        criado_por: userId,
      });

      // Duas guardas abertas (inconsistência no banco)
      await ctx.db.insert("person_dog_history", {
        organization_id: orgId,
        dog_id: dogId,
        pessoa_id: person1,
        inicio: 1000,
        tipo_inicio: "Adoção",
      });
      await ctx.db.insert("person_dog_history", {
        organization_id: orgId,
        dog_id: dogId,
        pessoa_id: person2,
        inicio: 2000,
        tipo_inicio: "Transferência",
      });

      const repo = new DogRepository(ctx.db, orgId);
      await expect(repo.findById(dogId)).rejects.toThrow(
        "Mais de um histórico vigente para o mesmo cão.",
      );
    });
  });
});
