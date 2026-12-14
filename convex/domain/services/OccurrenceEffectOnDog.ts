import type { Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import type { Dog } from "../entities/Dog";

export type OccurrenceEffectInput = {
  id?: Id<"occurrences">;
  _id?: Id<"occurrences">;
  data_ocorrencia: number;
  pessoa_id?: Id<"people">;
  new_pessoa_id?: Id<"people">;
};

const AFFECTING_TYPES = new Set([
  "Adoção",
  "Transferência de Tutor",
  "Devolução a ONG",
  "Abandono Suspeito",
  "Óbito",
  "Obito",
  "Fuga Confirmada",
]);

/**
 * «domain-service» Regra pura e sem estado que aplica o efeito de uma
 * ocorrência sobre o agregado `Dog` (animal e sua guarda vigente).
 *
 * É a ÚNICA fonte de quais tipos têm efeito sobre o animal no sistema.
 */
export class OccurrenceEffectOnDog {
  /** O tipo passa a guarda para outra pessoa, que precisa ser informada. */
  public static requiresDestinationPerson(typeName: string): boolean {
    return typeName === "Adoção" || typeName === "Transferência de Tutor";
  }

  /** Informa se o tipo de ocorrência produz alteração no animal ou na guarda. */
  public static hasEffect(typeName: string): boolean {
    return AFFECTING_TYPES.has(typeName);
  }

  public hasEffect(typeName: string): boolean {
    return OccurrenceEffectOnDog.hasEffect(typeName);
  }

  /**
   * Aplica o efeito correspondente ao tipo de ocorrência pelas operações da raiz Dog.
   * Retorna true se a ocorrência produziu efeito, ou false se o tipo não tem efeito.
   */
  public apply(
    dog: Dog,
    occurrence: OccurrenceEffectInput,
    typeName: string,
  ): boolean {
    const occurrenceId = occurrence.id ?? occurrence._id;
    const targetPersonId = occurrence.pessoa_id ?? occurrence.new_pessoa_id;

    switch (typeName) {
      case "Adoção": {
        if (!targetPersonId) {
          throw validationError("Adoção exige pessoa de destino.");
        }
        dog.transferCustody(targetPersonId, {
          em: occurrence.data_ocorrencia,
          tipo: typeName,
          ocorrencia: occurrenceId,
        });
        dog.changeStatus("adotado");
        return true;
      }

      case "Transferência de Tutor": {
        if (!targetPersonId) {
          throw validationError("Transferência exige pessoa de destino.");
        }
        dog.transferCustody(targetPersonId, {
          em: occurrence.data_ocorrencia,
          tipo: typeName,
          ocorrencia: occurrenceId,
        });
        return true;
      }

      case "Devolução a ONG": {
        dog.endCustody({
          em: occurrence.data_ocorrencia,
          tipo: typeName,
          ocorrencia: occurrenceId,
        });
        dog.changeStatus("na_ong");
        return true;
      }

      case "Abandono Suspeito": {
        dog.endCustody({
          em: occurrence.data_ocorrencia,
          tipo: typeName,
          ocorrencia: occurrenceId,
        });
        return true;
      }

      case "Óbito":
      case "Obito": {
        dog.endCustody({
          em: occurrence.data_ocorrencia,
          tipo: typeName,
          ocorrencia: occurrenceId,
        });
        dog.changeStatus("falecido");
        return true;
      }

      case "Fuga Confirmada": {
        dog.changeStatus("desaparecido");
        return true;
      }

      default:
        return false;
    }
  }
}
