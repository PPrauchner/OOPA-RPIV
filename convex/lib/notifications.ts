import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { normalizeMicrochip } from "../domainValidators";
import type { Permission } from "../permissions";
import { listOrganizationMembers } from "./memberships";

/** Teto do disparo dentro de uma mutation: o fan-out nao pode ser ilimitado. */
const MAX_FAN_OUT_USERS = 200;

type NotificationType = Doc<"notifications">["tipo"];
type EntityType = NonNullable<Doc<"notifications">["entidade_tipo"]>;

/**
 * Conta candidata ao disparo, ja com o vinculo **daquela** ONG.
 *
 * Carrega o `membership` inteiro porque parte do que decide o disparo e
 * preferencia por organizacao, nao da conta (issue #25): o alerta de resgate
 * e o primeiro caso, e ler `user.receber_alertas_resgate` notificaria pela
 * escolha feita em outra ONG.
 */
type NotifiableUser = Doc<"users"> & {
  permissions: Permission[];
  membership: Doc<"memberships">;
};

export async function insertNotification(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    userId: Id<"users">;
    tipo: NotificationType;
    titulo: string;
    mensagem: string;
    entidade_tipo?: EntityType;
    entidade_id?: string;
    criado_em?: number;
  },
): Promise<Id<"notifications">> {
  return await ctx.db.insert("notifications", {
    organization_id: args.organizationId,
    user_id: args.userId,
    tipo: args.tipo,
    titulo: args.titulo,
    mensagem: args.mensagem,
    entidade_tipo: args.entidade_tipo,
    entidade_id: args.entidade_id,
    lida: false,
    criado_em: args.criado_em ?? Date.now(),
  });
}

export async function fanOutNotification(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    shouldNotify: (user: NotifiableUser) => boolean;
    tipo: NotificationType;
    titulo: string;
    mensagem: string;
    entidade_tipo?: EntityType;
    entidade_id?: string;
  },
): Promise<number> {
  const members = await listOrganizationMembers(
    ctx,
    args.organizationId,
    MAX_FAN_OUT_USERS,
  );

  const now = Date.now();
  let count = 0;

  for (const { user, permissions, membership } of members) {
    if (!args.shouldNotify({ ...user, permissions, membership })) {
      continue;
    }

    await insertNotification(ctx, {
      organizationId: args.organizationId,
      userId: user._id,
      tipo: args.tipo,
      titulo: args.titulo,
      mensagem: args.mensagem,
      entidade_tipo: args.entidade_tipo,
      entidade_id: args.entidade_id,
      criado_em: now,
    });
    count += 1;
  }

  return count;
}

export async function notifyLegalOccurrence(
  ctx: MutationCtx,
  args: {
    organizationId: Id<"organizations">;
    occurrenceId: Id<"occurrences">;
    dogNome: string;
    typeNome: string;
    actorNome: string;
  },
): Promise<number> {
  return await fanOutNotification(ctx, {
    organizationId: args.organizationId,
    shouldNotify: (user) => user.permissions.includes("occurrences.read_legal"),
    tipo: "legal_occurrence",
    titulo: "Ocorrência legal registrada",
    mensagem: `${args.actorNome} registrou ${args.typeNome} para ${args.dogNome}.`,
    entidade_tipo: "occurrence",
    entidade_id: args.occurrenceId,
  });
}

export async function resolveNotificationHref(
  ctx: Pick<QueryCtx, "db">,
  notification: Doc<"notifications">,
): Promise<string | null> {
  if (notification.tipo === "dog_not_found" && notification.entidade_id) {
    return `/identify?microchip=${notification.entidade_id}`;
  }

  if (notification.entidade_tipo === "rescue_request" && notification.entidade_id) {
    return `/rescues/${notification.entidade_id}`;
  }

  if (notification.entidade_tipo === "dog" && notification.entidade_id) {
    return `/dogs/${notification.entidade_id}`;
  }

  if (notification.entidade_tipo === "person" && notification.entidade_id) {
    return `/people/${notification.entidade_id}`;
  }

  if (notification.entidade_tipo === "occurrence" && notification.entidade_id) {
    const occurrence = await ctx.db.get(
      "occurrences",
      notification.entidade_id as Id<"occurrences">,
    );
    if (!occurrence) {
      return null;
    }
    return `/dogs/${occurrence.dog_id}/occurrences/${occurrence._id}`;
  }

  if (notification.entidade_tipo === "adoption_followup" && notification.entidade_id) {
    return "/adoptions/followups";
  }

  return null;
}

export function formatMicrochipForMessage(microchip: string): string {
  const digits = normalizeMicrochip(microchip);
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
}
