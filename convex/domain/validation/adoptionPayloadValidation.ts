import type { ValidationNotification } from "./ValidationNotification";

export type AdoptionPayloadFields = {
  data_adocao: number;
  numero_termo_adocao: string;
  condicoes_adocao: string;
  confirmou_documentos: boolean;
  confirmou_orientacoes: boolean;
};

/**
 * Varre os campos obrigatórios do termo de adoção e acumula todas as falhas
 * na `ValidationNotification`, sem interromper no primeiro erro.
 */
export function collectAdoptionPayloadErrors(
  payload: AdoptionPayloadFields,
  notification: ValidationNotification,
): void {
  notification.addIf(
    !Number.isFinite(payload.data_adocao) || payload.data_adocao <= 0,
    "Data de adoção inválida.",
  );
  notification.addIf(
    !payload.numero_termo_adocao.trim(),
    "Número do termo de adoção obrigatório.",
  );
  notification.addIf(
    !payload.condicoes_adocao.trim(),
    "Condições de adoção obrigatórias.",
  );
  notification.addIf(
    !payload.confirmou_documentos,
    "Confirme a entrega dos documentos.",
  );
  notification.addIf(
    !payload.confirmou_orientacoes,
    "Confirme as orientacoes ao tutor.",
  );
}
