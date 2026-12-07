import { describe, expect, it, vi } from "vitest";

import type { Doc, Id } from "../../../_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../../../_generated/server";
import { Bairro } from "../../../domain/entities/Bairro";
import { Organization } from "../../../domain/entities/Organization";
import { OrganizationProfile } from "../../../domain/entities/OrganizationProfile";
import type { BairroLookup } from "../../../domain/services/BairroLookup";
import type { BairroNameLookup } from "../../../domain/services/BairroService";
import { ERROR_CODES, PersistenceException } from "../../../errors";
import { OrganizationProfileRepository } from "../../../repositories/OrganizationProfileRepository";
import { OrganizationRepository } from "../../../repositories/OrganizationRepository";

const ORG_ID = "organizations_1" as Id<"organizations">;
const BAIRRO_ID = "bairros_1" as Id<"bairros">;
const SETTINGS_ID = "organization_settings_1" as Id<"organization_settings">;
const USER_ID = "users_1" as Id<"users">;

function failingWriter(technicalMessage: string): DatabaseWriter {
  return {
    insert: vi.fn(() => Promise.reject(new Error(technicalMessage))),
    patch: vi.fn(() => Promise.reject(new Error(technicalMessage))),
    query: vi.fn(() => ({
      withIndex: () => ({
        unique: () => Promise.resolve(null),
      }),
    })),
  } as unknown as DatabaseWriter;
}

describe("OrganizationRepository e OrganizationProfileRepository", () => {
  it("OrganizationRepository embrulha falha do banco em PersistenceException sem vazar mensagem técnica", async () => {
    const technical = "SQLITE_BUSY: database table organizations locked at writeTx#99";
    const repo = new OrganizationRepository(failingWriter(technical));
    const org = Organization.create({
      nome: "ONG Teste",
      cidade: "Bagé",
      slug: "ong-teste",
    });

    let caught: unknown;
    try {
      await repo.save(org, USER_ID);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(PersistenceException);
    const err = caught as PersistenceException;
    expect(err.data.code).toBe(ERROR_CODES.PERSISTENCE_ERROR);
    expect(err.data.message).not.toContain("SQLITE_BUSY");
    expect(err.data.message).not.toContain("writeTx");
  });

  it("OrganizationProfileRepository embrulha falha do banco em PersistenceException sem vazar mensagem técnica", async () => {
    const technical = "CONVEX_INTERNAL_WRITE_CONFLICT: OCC retry limit exceeded";
    const repo = new OrganizationProfileRepository(failingWriter(technical), {
      findById: () => Promise.resolve(null),
      isActive: () => Promise.resolve(true),
    });
    const profile = OrganizationProfile.create({
      razao_social: "Associação Teste",
      cnpj: "11222333000181",
    });

    let caught: unknown;
    try {
      await repo.save(ORG_ID, profile, USER_ID);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(PersistenceException);
    const err = caught as PersistenceException;
    expect(err.data.code).toBe(ERROR_CODES.PERSISTENCE_ERROR);
    expect(err.data.message).not.toContain("CONVEX_INTERNAL_WRITE_CONFLICT");
    expect(err.data.message).not.toContain("OCC");
  });

  it("OrganizationProfileRepository faz Data Mapper de bairro_id ↔ Bairro na leitura e gravação", async () => {
    const bairroDoc: Doc<"bairros"> = {
      _id: BAIRRO_ID,
      _creationTime: 1,
      organization_id: ORG_ID,
      nome: "Centro",
      ativo: true,
      criado_em: 1,
    };
    const settingsDoc: Doc<"organization_settings"> = {
      _id: SETTINGS_ID,
      _creationTime: 1,
      organization_id: ORG_ID,
      razao_social: "Associação Teste",
      cnpj: "11222333000181",
      bairro_id: BAIRRO_ID,
      atualizado_em: 100,
      atualizado_por: USER_ID,
    };

    const insertMock = vi.fn(() => Promise.resolve(SETTINGS_ID));
    const uniqueMock = vi
      .fn()
      .mockResolvedValueOnce(settingsDoc)
      .mockResolvedValueOnce(null);
    const db = {
      insert: insertMock,
      patch: vi.fn(),
      query: vi.fn(() => ({
        withIndex: () => ({
          unique: uniqueMock,
        }),
      })),
    } as unknown as DatabaseReader & DatabaseWriter;

    const bairroLookup: BairroLookup & BairroNameLookup = {
      findById: vi.fn(() => Promise.resolve(bairroDoc)),
      isActive: vi.fn(() => Promise.resolve(true)),
      findIdByName: vi.fn(() => Promise.resolve(BAIRRO_ID)),
    };

    const repo = new OrganizationProfileRepository(db, bairroLookup);

    // Leitura: converte bairro_id -> objeto Bairro
    const record = await repo.findByOrganization(ORG_ID);
    expect(record?.profile.bairro?.nome).toBe("Centro");
    expect(record?.profile.bairro?.id).toBe(BAIRRO_ID);

    // Gravação: recebe entidade com objeto Bairro (sem id explícito) e grava bairro_id
    const profileToSave = OrganizationProfile.create({
      razao_social: "Associação Teste",
      cnpj: "11222333000181",
      bairro: Bairro.create("Centro"),
    });
    await repo.save(ORG_ID, profileToSave, USER_ID);

    expect(insertMock).toHaveBeenCalledWith(
      "organization_settings",
      expect.objectContaining({
        bairro_id: BAIRRO_ID,
      }),
    );
  });
});
