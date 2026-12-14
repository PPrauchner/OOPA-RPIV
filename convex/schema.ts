import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import {
  adoptionPayloadValidator,
  adoptionFollowupStatusValidator,
  appointmentStatusValidator,
  appointmentTypeValidator,
  castrationAnimalDescricaoValidator,
  castrationStatusValidator,
  dogSexValidator,
  dogSizeValidator,
  dogSpeciesValidator,
  dogStatusValidator,
  entityTypeValidator,
  membershipAcceptanceValidator,
  notificationTypeValidator,
  occurrenceCategoryValidator,
  organizationStatusValidator,
  personPapelValidator,
  personSnapshotValidator,
  publicReportStatusValidator,
  rescueStatusValidator,
  serviceCategoryValidator,
  severityValidator,
  supplyCategoryValidator,
} from "./domainValidators";
import { permissionValidator } from "./permissions";

/**
 * O tenant. Toda tabela de dominio carrega este campo, e ele e a primeira
 * coluna de todo indice de listagem — sem isso a consulta varre a base inteira
 * e filtra depois. Ficam de fora, de proposito: `users` (a conta e global),
 * `password_reset_tokens` (segue a conta) e `ocr_logs` (telemetria tecnica).
 */
const organizationField = {
  organization_id: v.id("organizations"),
};

const auditMetadataFields = {
  ...organizationField,
  actor_user_id: v.optional(v.id("users")),
  action: v.string(),
  entity_type: entityTypeValidator,
  entity_id: v.optional(v.string()),
  summary: v.string(),
  metadata: v.optional(v.any()),
  created_at: v.number(),
};

const timestampFields = {
  criado_em: v.number(),
  criado_por: v.optional(v.id("users")),
  atualizado_em: v.optional(v.number()),
  atualizado_por: v.optional(v.id("users")),
};

const { users: _authUsersTable, ...otherAuthTables } = authTables;
void _authUsersTable;

export default defineSchema({
  ...otherAuthTables,

  // A raiz do tenant. O slug e publico por desenho — e o link que a ONG
  // distribui — e imutavel depois de criado (ver `lib/organizations.ts`).
  organizations: defineTable({
    nome: v.string(),
    cidade: v.string(),
    slug: v.string(),
    cnpj: v.optional(v.string()),
    email: v.optional(v.string()),
    telefone: v.optional(v.string()),
    situacao: organizationStatusValidator,
    ...timestampFields,
  })
    .index("by_slug", ["slug"])
    .index("by_situacao", ["situacao"])
    .index("by_cnpj", ["cnpj"]),

  // O vinculo entre uma conta e uma ONG. E aqui que a permissao mora: a mesma
  // conta pode ser `manage` numa ONG e `read` em outra.
  memberships: defineTable({
    user_id: v.id("users"),
    organization_id: v.id("organizations"),
    permissions: v.array(permissionValidator),
    ativo: v.boolean(),
    aceite: membershipAcceptanceValidator,
    aceito_em: v.optional(v.number()),
    // Preferencia de alerta de resgate, **por ONG** (issue #25). Fica no
    // vinculo, e nao na conta: uma organizacao em que a pessoa so tem leitura
    // nao deveria notifica-la, e desligar o alerta numa nao pode calar a
    // outra. Ausente significa ligado — quem nunca mexeu recebe.
    receber_alertas_resgate: v.optional(v.boolean()),
    ...timestampFields,
  })
    .index("by_user", ["user_id"])
    .index("by_user_and_organization", ["user_id", "organization_id"])
    .index("by_organization", ["organization_id"])
    .index("by_organization_and_active", ["organization_id", "ativo"]),

  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    nome: v.string(),
    telefone: v.optional(v.string()),
    organizacao: v.string(),
    ativo: v.boolean(),
    ultimo_acesso_em: v.optional(v.number()),
    // Atributo da **conta** (issue #25): quem e veterinario e veterinario em
    // qualquer ONG, e nao precisa ser remarcado a cada organizacao. Nome e
    // telefone seguem a mesma logica — a pessoa e a mesma em todas.
    veterinario: v.optional(v.boolean()),
    // Administrador da plataforma (ADR 0001 / D03): opera o console da
    // plataforma fora de qualquer vinculo de ONG.
    platform_admin: v.optional(v.boolean()),
    // Legado da issue #25: o atributo desceu para `memberships.receber_alertas_resgate`.
    // Mantido como opcional no schema para documentos legados da base.
    receber_alertas_resgate: v.optional(v.boolean()),
    // A ONG que a pessoa escolheu no seletor. E preferencia, nao permissao: a
    // resolucao so a honra se o vinculo ainda for efetivo e a ONG estiver
    // operante (ver `lib/memberships.ts`). Ausente enquanto ninguem escolheu.
    active_organization_id: v.optional(v.id("organizations")),
    ...timestampFields,
  })
    .index("email", ["email"])
    .index("by_active", ["ativo"]),

  // O convite e para entrar numa ONG, entao pertence a ela. `by_token_hash`
  // continua global de proposito: quem chega pelo link do e-mail ainda nao tem
  // ONG — o token e que revela qual e.
  user_invites: defineTable({
    ...organizationField,
    user_id: v.id("users"),
    email: v.string(),
    // Convite para uma conta que ja existe (segunda ONG): aceitar so efetiva o
    // vinculo, nao cria senha. Ausente nos convites anteriores a essa regra.
    conta_existente: v.optional(v.boolean()),
    // O que a ONG digitou no convite. Enquanto o vinculo esta pendente, a
    // ficha da equipe mostra isto, e nao a conta global — que diria se a
    // pessoa ja usa a plataforma. Ausente nos convites anteriores a essa regra.
    nome: v.optional(v.string()),
    organizacao: v.optional(v.string()),
    telefone: v.optional(v.string()),
    token_hash: v.string(),
    expires_at: v.number(),
    used_at: v.optional(v.number()),
    criado_em: v.number(),
    criado_por: v.id("users"),
  })
    .index("by_token_hash", ["token_hash"])
    .index("by_organization_and_email", ["organization_id", "email"]),

  password_reset_tokens: defineTable({
    user_id: v.id("users"),
    email: v.string(),
    token_hash: v.string(),
    expires_at: v.number(),
    used_at: v.optional(v.number()),
    criado_em: v.number(),
  }).index("by_token_hash", ["token_hash"]),

  permission_templates: defineTable({
    ...organizationField,
    nome: v.string(),
    descricao: v.string(),
    permissions: v.array(permissionValidator),
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_organization", ["organization_id"]),

  dogs: defineTable({
    ...organizationField,
    microchip: v.optional(v.string()),
    nome: v.string(),
    especie: v.optional(dogSpeciesValidator),
    sexo: dogSexValidator,
    data_nascimento_aproximada: v.optional(v.number()),
    porte: dogSizeValidator,
    raca_aparente: v.optional(v.string()),
    cor_pelagem: v.optional(v.string()),
    caracteristicas_visuais: v.optional(v.string()),
    caracteristicas_comportamentais: v.optional(v.string()),
    condicoes_saude: v.optional(v.string()),
    castrado: v.boolean(),
    vacinas_em_dia: v.boolean(),
    foto_perfil_storage_id: v.optional(v.id("_storage")),
    status_atual: dogStatusValidator,
    pessoa_atual_id: v.optional(v.id("people")),
    observacoes: v.optional(v.string()),
    ...timestampFields,
  })
    // Listagem sem filtro: so a ONG no prefixo, para a ordem dentro do tenant
    // continuar sendo a de criacao. Um indice composto ordenaria pela segunda
    // coluna, jogando quem nao tem o campo para o fim.
    .index("by_organization", ["organization_id"])
    .index("by_organization_and_microchip", ["organization_id", "microchip"])
    .index("by_organization_and_status", ["organization_id", "status_atual"])
    .index("by_organization_and_pessoa", ["organization_id", "pessoa_atual_id"]),

  // Escopada indiretamente pelo cao, mas carrega a ONG assim mesmo: a regra de
  // acesso decide sem precisar carregar o documento pai.
  dog_photos: defineTable({
    ...organizationField,
    dog_id: v.id("dogs"),
    storage_id: v.id("_storage"),
    descricao: v.optional(v.string()),
    criado_em: v.number(),
    criado_por: v.optional(v.id("users")),
  }).index("by_organization_and_dog", ["organization_id", "dog_id"]),

  people: defineTable({
    ...organizationField,
    nome_completo: v.string(),
    cpf: v.optional(v.string()),
    rg: v.optional(v.string()),
    telefone: v.optional(v.string()),
    email: v.optional(v.string()),
    endereco_logradouro: v.optional(v.string()),
    endereco_numero: v.optional(v.string()),
    endereco_complemento: v.optional(v.string()),
    endereco_cep: v.optional(v.string()),
    bairro_id: v.optional(v.id("bairros")),
    data_nascimento: v.optional(v.number()),
    data_cadastro_cadunico: v.optional(v.number()),
    papeis: v.optional(v.array(personPapelValidator)),
    observacoes: v.optional(v.string()),
    ...timestampFields,
  })
    .index("by_organization", ["organization_id"])
    .index("by_organization_and_cpf", ["organization_id", "cpf"])
    .index("by_organization_and_rg", ["organization_id", "rg"])
    .index("by_organization_and_bairro", ["organization_id", "bairro_id"]),

  // Deixa de ser catalogo global: cada ONG tem a sua lista de bairros.
  bairros: defineTable({
    ...organizationField,
    nome: v.string(),
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_organization_and_nome", ["organization_id", "nome"]),

  occurrence_types: defineTable({
    ...organizationField,
    nome: v.string(),
    categoria: occurrenceCategoryValidator,
    requer_foto: v.boolean(),
    gravidade_padrao: severityValidator,
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_organization_and_nome", ["organization_id", "nome"]),

  occurrences: defineTable({
    ...organizationField,
    dog_id: v.optional(v.id("dogs")),
    pessoa_id: v.optional(v.id("people")),
    pessoa_snapshot: v.optional(personSnapshotValidator),
    atribuivel_a_pessoa: v.boolean(),
    occurrence_type_id: v.id("occurrence_types"),
    gravidade: severityValidator,
    data_ocorrencia: v.number(),
    bairro_id: v.optional(v.id("bairros")),
    local_descricao: v.optional(v.string()),
    descricao: v.string(),
    registrado_por: v.id("users"),
    original_id: v.optional(v.id("occurrences")),
    adoption_payload: v.optional(adoptionPayloadValidator),
    criado_em: v.number(),
  })
    .index("by_organization_and_dog", ["organization_id", "dog_id"])
    .index("by_organization_and_pessoa", ["organization_id", "pessoa_id"])
    .index("by_organization_and_type", ["organization_id", "occurrence_type_id"])
    .index("by_organization_and_gravity", ["organization_id", "gravidade"])
    .index("by_organization_and_bairro", ["organization_id", "bairro_id"])
    .index("by_organization_and_original", ["organization_id", "original_id"])
    .index("by_organization_and_date", ["organization_id", "data_ocorrencia"]),

  occurrence_photos: defineTable({
    ...organizationField,
    occurrence_id: v.id("occurrences"),
    // Opcional durante o backfill. Ausente significa acesso ao arquivo recusado.
    occurrence_type_id: v.optional(v.id("occurrence_types")),
    storage_id: v.id("_storage"),
    descricao: v.optional(v.string()),
    criado_em: v.number(),
    criado_por: v.optional(v.id("users")),
  }).index("by_organization_and_occurrence", ["organization_id", "occurrence_id"]),

  private_files: defineTable({
    ...organizationField,
    storage_id: v.id("_storage"),
    kind: v.union(
      v.literal("dog_profile"),
      v.literal("adoption_document"),
      v.literal("appointment_document"),
      v.literal("medical_attachment"),
      v.literal("public_report_photo"),
      v.literal("rescue_photo"),
      v.literal("dog_photo_asset"),
      v.literal("occurrence_photo_asset"),
    ),
  })
    .index("by_organization_storage_kind", ["organization_id", "storage_id", "kind"])
    .index("by_storage_id", ["storage_id"]),

  person_dog_history: defineTable({
    ...organizationField,
    dog_id: v.id("dogs"),
    pessoa_id: v.id("people"),
    inicio: v.number(),
    fim: v.optional(v.number()),
    tipo_inicio: v.string(),
    tipo_fim: v.optional(v.string()),
    occurrence_id_inicio: v.optional(v.id("occurrences")),
    occurrence_id_fim: v.optional(v.id("occurrences")),
  })
    .index("by_organization_and_dog", ["organization_id", "dog_id"])
    .index("by_organization_and_pessoa", ["organization_id", "pessoa_id"]),

  // A notificacao e da conta **dentro de uma ONG**: quem tem dois vinculos nao
  // pode ver as duas organizacoes na mesma lista.
  notifications: defineTable({
    ...organizationField,
    user_id: v.id("users"),
    tipo: notificationTypeValidator,
    titulo: v.string(),
    mensagem: v.string(),
    entidade_tipo: v.optional(entityTypeValidator),
    entidade_id: v.optional(v.string()),
    lida: v.boolean(),
    criado_em: v.number(),
    lida_em: v.optional(v.number()),
  })
    .index("by_organization_and_user_unread", ["organization_id", "user_id", "lida"])
    .index("by_organization_and_user_and_created", [
      "organization_id",
      "user_id",
      "criado_em",
    ]),

  audit_logs: defineTable(auditMetadataFields).index("by_organization_and_created_at", [
    "organization_id",
    "created_at",
  ]),

  ocr_logs: defineTable({
    user_id: v.id("users"),
    success: v.boolean(),
    candidate: v.optional(v.string()),
    confidence: v.optional(v.number()),
    failure_code: v.optional(v.string()),
    failure_message: v.optional(v.string()),
    created_at: v.number(),
  }).index("by_created_at", ["created_at"]),

  public_reports: defineTable({
    ...organizationField,
    nome_denunciante: v.optional(v.string()),
    contato: v.optional(v.string()),
    tipo_denuncia: v.string(),
    descricao: v.string(),
    bairro_id: v.optional(v.id("bairros")),
    local_descricao: v.optional(v.string()),
    fotos: v.array(v.id("_storage")),
    status: publicReportStatusValidator,
    occurrence_id_gerada: v.optional(v.id("occurrences")),
    criado_em: v.number(),
  })
    .index("by_organization_and_status", ["organization_id", "status"])
    .index("by_organization_and_bairro", ["organization_id", "bairro_id"])
    .index("by_organization_and_criado_em", ["organization_id", "criado_em"]),

  rescue_requests: defineTable({
    ...organizationField,
    solicitante_id: v.optional(v.id("people")),
    tipo: v.string(),
    gravidade: severityValidator,
    descricao_solicitante: v.string(),
    bairro_id: v.optional(v.id("bairros")),
    local_descricao: v.optional(v.string()),
    status: rescueStatusValidator,
    descricao_ong: v.optional(v.string()),
    dog_id: v.optional(v.id("dogs")),
    fotos: v.array(v.id("_storage")),
    criado_por: v.id("users"),
    criado_em: v.number(),
    atualizado_em: v.optional(v.number()),
  })
    .index("by_organization_and_status", ["organization_id", "status"])
    .index("by_organization_and_gravity", ["organization_id", "gravidade"])
    .index("by_organization_and_bairro", ["organization_id", "bairro_id"])
    .index("by_organization_and_dog", ["organization_id", "dog_id"])
    .index("by_organization_and_criado_em", ["organization_id", "criado_em"]),

  castration_requests: defineTable({
    ...organizationField,
    pessoa_id: v.id("people"),
    dog_id: v.optional(v.id("dogs")),
    animal_descricao: castrationAnimalDescricaoValidator,
    data_solicitacao: v.number(),
    data_agendada: v.optional(v.number()),
    status: castrationStatusValidator,
    observacoes: v.optional(v.string()),
    criado_por: v.id("users"),
    criado_em: v.number(),
  })
    .index("by_organization_and_status", ["organization_id", "status"])
    .index("by_organization_and_status_and_data_agendada", [
      "organization_id",
      "status",
      "data_agendada",
    ])
    .index("by_organization_and_data_solicitacao", [
      "organization_id",
      "data_solicitacao",
    ])
    .index("by_organization_and_pessoa", ["organization_id", "pessoa_id"])
    .index("by_organization_and_dog", ["organization_id", "dog_id"]),

  // Deixa de ser registro unico: uma linha por ONG.
  organization_settings: defineTable({
    ...organizationField,
    razao_social: v.string(),
    nome_fantasia: v.optional(v.string()),
    cnpj: v.string(),
    inscricao_estadual: v.optional(v.string()),
    endereco_logradouro: v.optional(v.string()),
    endereco_numero: v.optional(v.string()),
    endereco_complemento: v.optional(v.string()),
    endereco_cep: v.optional(v.string()),
    bairro_id: v.optional(v.id("bairros")),
    telefone: v.optional(v.string()),
    email: v.optional(v.string()),
    logo_storage_id: v.optional(v.id("_storage")),
    cor_marca: v.optional(v.string()),
    cor_superficie: v.optional(v.string()),
    atualizado_em: v.optional(v.number()),
    atualizado_por: v.optional(v.id("users")),
  }).index("by_organization", ["organization_id"]),

  services: defineTable({
    ...organizationField,
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: serviceCategoryValidator,
    valor_padrao: v.number(),
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_organization", ["organization_id"]),

  supplies: defineTable({
    ...organizationField,
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: supplyCategoryValidator,
    unidade_medida: v.optional(v.string()),
    valor_padrao: v.number(),
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_organization", ["organization_id"]),

  service_appointments: defineTable({
    ...organizationField,
    dog_id: v.id("dogs"),
    solicitante_id: v.optional(v.id("people")),
    veterinario_user_id: v.id("users"),
    tipo_atendimento: appointmentTypeValidator,
    data_atendimento: v.number(),
    historico: v.string(),
    servicos: v.array(
      v.object({
        service_id: v.id("services"),
        quantidade: v.number(),
        valor_unitario: v.number(),
      }),
    ),
    insumos: v.array(
      v.object({
        supply_id: v.id("supplies"),
        quantidade: v.number(),
        valor_unitario: v.number(),
      }),
    ),
    desconto_valor: v.optional(v.number()),
    valor_total: v.number(),
    nota_fiscal_storage_id: v.optional(v.id("_storage")),
    nota_fiscal_numero: v.optional(v.string()),
    nota_fiscal_valor: v.optional(v.number()),
    data_emissao_nota_fiscal: v.optional(v.number()),
    status: appointmentStatusValidator,
    ...timestampFields,
  })
    .index("by_organization_and_date", ["organization_id", "data_atendimento"])
    .index("by_organization_and_status_and_date", [
      "organization_id",
      "status",
      "data_atendimento",
    ])
    .index("by_organization_and_dog_and_date", [
      "organization_id",
      "dog_id",
      "data_atendimento",
    ])
    .index("by_organization_and_person_and_date", [
      "organization_id",
      "solicitante_id",
      "data_atendimento",
    ]),

  medical_records: defineTable({
    ...organizationField,
    dog_id: v.id("dogs"),
    appointment_id: v.optional(v.id("service_appointments")),
    data_atendimento: v.number(),
    tipo: appointmentTypeValidator,
    veterinario_user_id: v.id("users"),
    anamnese: v.optional(v.string()),
    diagnostico: v.optional(v.string()),
    procedimentos: v.optional(v.string()),
    medicamentos: v.optional(v.string()),
    peso_kg: v.optional(v.number()),
    temperatura_c: v.optional(v.number()),
    anexos: v.array(v.id("_storage")),
    ...timestampFields,
  })
    .index("by_organization_and_dog_and_date", [
      "organization_id",
      "dog_id",
      "data_atendimento",
    ])
    .index("by_organization_and_appointment", ["organization_id", "appointment_id"])
    .index("by_organization_and_date", ["organization_id", "data_atendimento"]),

  adoption_followups: defineTable({
    ...organizationField,
    dog_id: v.id("dogs"),
    pessoa_id: v.id("people"),
    occurrence_id_adocao: v.id("occurrences"),
    data_prevista: v.number(),
    sequencia: v.number(),
    status: adoptionFollowupStatusValidator,
    tentativas: v.number(),
    ultima_tentativa_em: v.optional(v.number()),
    resultado: v.optional(v.string()),
    notificado_em: v.optional(v.number()),
    ocorrencia_visita_id: v.optional(v.id("occurrences")),
    ...timestampFields,
  })
    .index("by_organization_and_due", ["organization_id", "data_prevista"])
    .index("by_organization_and_status_and_due", [
      "organization_id",
      "status",
      "data_prevista",
    ])
    .index("by_organization_and_dog_and_due", [
      "organization_id",
      "dog_id",
      "data_prevista",
    ])
    .index("by_organization_and_adoption_occurrence", [
      "organization_id",
      "occurrence_id_adocao",
    ]),
});
