import { describe, expect, it, vi } from "vitest";

import type { Id } from "../../_generated/dataModel";
import type { OrganizationRepository } from "../../repositories/OrganizationRepository";
import { Organization } from "../entities/Organization";
import { OrganizationSettings } from "../entities/OrganizationSettings";
import type { OrganizationService } from "../services/OrganizationService";
import type { OrganizationSettingsService } from "../services/OrganizationSettingsService";
import {
  OrganizationSettingsValidator,
  OrganizationValidator,
} from "./OrganizationValidator";

describe("Cadeia de Responsabilidade de Camada: OrganizationValidator", () => {
  const dummyOrgId = "k1700000000000000000000001" as Id<"organizations">;

  it("quando a validação de contexto passa, chama o próximo elo uma vez", async () => {
    const saveMock = vi.fn().mockResolvedValue(dummyOrgId);
    const suspendMock = vi.fn();
    const reactivateMock = vi.fn();

    const nextService: OrganizationService = {
      save: saveMock,
      suspend: suspendMock,
      reactivate: reactivateMock,
    };

    const mockRepo = {
      findDocBySlug: vi.fn().mockResolvedValue(null),
      findDocByCnpj: vi.fn().mockResolvedValue(null),
      findBairroById: vi.fn().mockResolvedValue({ ativo: true }),
    } as unknown as OrganizationRepository;

    const validator = new OrganizationValidator(nextService, mockRepo);

    const org = Organization.create({
      nome: "ONG Esperança",
      slug: "ong-esperanca",
      cidade: "Alegrete",
      cnpj: "11.222.333/0001-81",
    });

    const result = await validator.save(org);

    expect(result).toBe(dummyOrgId);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock).toHaveBeenCalledWith(org, undefined);
  });

  it("quando a validação falha (ex: slug já existe), NÃO chama o próximo elo", async () => {
    const saveMock = vi.fn().mockResolvedValue(dummyOrgId);
    const suspendMock = vi.fn();
    const reactivateMock = vi.fn();

    const nextService: OrganizationService = {
      save: saveMock,
      suspend: suspendMock,
      reactivate: reactivateMock,
    };

    const mockRepo = {
      findDocBySlug: vi.fn().mockResolvedValue({ _id: "other_id", slug: "ong-esperanca" }),
      findDocByCnpj: vi.fn().mockResolvedValue(null),
      findBairroById: vi.fn().mockResolvedValue(null),
    } as unknown as OrganizationRepository;

    const validator = new OrganizationValidator(nextService, mockRepo);

    const org = Organization.create({
      nome: "ONG Esperança",
      slug: "ong-esperanca",
      cidade: "Alegrete",
    });

    await expect(validator.save(org)).rejects.toThrow("Já existe uma ONG com este slug.");
    expect(saveMock).not.toHaveBeenCalled();
  });
});

describe("Cadeia de Responsabilidade de Camada: OrganizationSettingsValidator", () => {
  const dummyOrgId = "k1700000000000000000000001" as Id<"organizations">;
  const dummySettingsId = "k2700000000000000000000001" as Id<"organization_settings">;

  it("quando a validação passa, chama o próximo elo uma vez", async () => {
    const saveMock = vi.fn().mockResolvedValue(dummySettingsId);

    const nextService: OrganizationSettingsService = {
      save: saveMock,
    };

    const mockRepo = {
      findDocBySlug: vi.fn().mockResolvedValue(null),
      findDocByCnpj: vi.fn().mockResolvedValue(null),
      findBairroById: vi.fn().mockResolvedValue({ ativo: true }),
    } as unknown as OrganizationRepository;

    const validator = new OrganizationSettingsValidator(nextService, mockRepo);

    const settings = OrganizationSettings.create({
      organizationId: dummyOrgId,
      razaoSocial: "Associação Esperança",
      cnpj: "11.222.333/0001-81",
    });

    const result = await validator.save(settings);

    expect(result).toBe(dummySettingsId);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock).toHaveBeenCalledWith(settings, undefined);
  });

  it("quando o CNPJ já pertence a outra ONG, NÃO chama o próximo elo", async () => {
    const saveMock = vi.fn().mockResolvedValue(dummySettingsId);

    const nextService: OrganizationSettingsService = {
      save: saveMock,
    };

    const mockRepo = {
      findDocBySlug: vi.fn().mockResolvedValue(null),
      findDocByCnpj: vi.fn().mockResolvedValue({
        _id: "other_org_id" as Id<"organizations">,
        cnpj: "11222333000181",
      }),
      findBairroById: vi.fn().mockResolvedValue(null),
    } as unknown as OrganizationRepository;

    const validator = new OrganizationSettingsValidator(nextService, mockRepo);

    const settings = OrganizationSettings.create({
      organizationId: dummyOrgId,
      razaoSocial: "Associação Esperança",
      cnpj: "11.222.333/0001-81",
    });

    await expect(validator.save(settings)).rejects.toThrow("Já existe uma ONG com este CNPJ.");
    expect(saveMock).not.toHaveBeenCalled();
  });
});
