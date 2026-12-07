import type { Id } from "../_generated/dataModel";
import type { DatabaseReader, DatabaseWriter } from "../_generated/server";
import { Bairro } from "../domain/entities/Bairro";
import {
  OrganizationProfile,
  type OrganizationProfileInput,
} from "../domain/entities/OrganizationProfile";
import type { OrganizationProfileService } from "../domain/services/OrganizationProfileService";
import type { OrganizationService } from "../domain/services/OrganizationService";
import { OrganizationProfileValidator } from "../domain/validation/OrganizationProfileValidator";
import { OrganizationValidator } from "../domain/validation/OrganizationValidator";
import { BairroRepository } from "../repositories/BairroRepository";
import { OrganizationProfileRepository } from "../repositories/OrganizationProfileRepository";
import { OrganizationRepository } from "../repositories/OrganizationRepository";

export type OrganizationProfileMutationInput = Omit<OrganizationProfileInput, "bairro"> & {
  bairro_id?: Id<"bairros">;
};

/**
 * Composition root do domínio de Organização (IoC manual).
 *
 * Por que repositories não são Singleton no Convex:
 * Convex não tem container de DI e cada execução de query/mutation recebe um
 * `ctx.db` novo — em módulos com `orgQuery`/`orgMutation`, esse `ctx.db` já
 * vem isolado para a ONG ativa. Guardar um repository em Singleton vazaria o
 * `db` de uma ONG para outra.
 */
export function organizationServices(ctx: { db: DatabaseReader | DatabaseWriter }) {
  const organizationRepository = new OrganizationRepository(ctx.db);
  const bairroRepository = new BairroRepository(ctx.db);
  const organizationProfileRepository = new OrganizationProfileRepository(
    ctx.db,
    bairroRepository,
  );

  const organizations: OrganizationService = new OrganizationValidator(
    organizationRepository,
    organizationRepository,
  );

  const organizationProfiles: OrganizationProfileService = new OrganizationProfileValidator(
    {
      organizations: organizationRepository,
      bairros: bairroRepository,
    },
    organizationProfileRepository,
  );

  async function resolveOrganizationProfile(
    input: OrganizationProfileMutationInput,
  ): Promise<OrganizationProfile> {
    const { bairro_id: bairroRef, ...profileFields } = input;
    let bairro: Bairro | undefined;
    if (bairroRef) {
      const bairroDoc = await bairroRepository.findById(bairroRef);
      bairro = bairroDoc
        ? Bairro.fromDocument(bairroDoc, bairroDoc._id)
        : Bairro.fromDocument({ nome: "", ativo: false }, bairroRef);
    }
    return OrganizationProfile.create({ ...profileFields, bairro });
  }

  return {
    organizations,
    organizationRepository,
    organizationProfiles,
    organizationProfileRepository,
    resolveOrganizationProfile,
  };
}
