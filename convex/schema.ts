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

const auditMetadataFields = {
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
    .index("by_situacao", ["situacao"]),

  // O vinculo entre uma conta e uma ONG. E aqui que a permissao mora: a mesma
  // conta pode ser `manage` numa ONG e `read` em outra.
  memberships: defineTable({
    user_id: v.id("users"),
    organization_id: v.id("organizations"),
    permissions: v.array(permissionValidator),
    ativo: v.boolean(),
    aceite: membershipAcceptanceValidator,
    aceito_em: v.optional(v.number()),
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
    veterinario: v.optional(v.boolean()),
    receber_alertas_resgate: v.optional(v.boolean()),
    ...timestampFields,
  })
    .index("email", ["email"])
    .index("by_active", ["ativo"])
    .index("by_organization_and_active", ["organizacao", "ativo"]),

  user_invites: defineTable({
    user_id: v.id("users"),
    email: v.string(),
    token_hash: v.string(),
    expires_at: v.number(),
    used_at: v.optional(v.number()),
    criado_em: v.number(),
    criado_por: v.id("users"),
  })
    .index("by_token_hash", ["token_hash"])
    .index("by_email", ["email"]),

  password_reset_tokens: defineTable({
    user_id: v.id("users"),
    email: v.string(),
    token_hash: v.string(),
    expires_at: v.number(),
    used_at: v.optional(v.number()),
    criado_em: v.number(),
  }).index("by_token_hash", ["token_hash"]),

  permission_templates: defineTable({
    nome: v.string(),
    descricao: v.string(),
    permissions: v.array(permissionValidator),
    ativo: v.boolean(),
    ...timestampFields,
  }),

  dogs: defineTable({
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
    .index("by_microchip", ["microchip"])
    .index("by_status", ["status_atual"])
    .index("by_pessoa", ["pessoa_atual_id"]),

  dog_photos: defineTable({
    dog_id: v.id("dogs"),
    storage_id: v.id("_storage"),
    descricao: v.optional(v.string()),
    criado_em: v.number(),
    criado_por: v.optional(v.id("users")),
  }).index("by_dog", ["dog_id"]),

  people: defineTable({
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
    .index("by_cpf", ["cpf"])
    .index("by_rg", ["rg"])
    .index("by_bairro", ["bairro_id"]),

  bairros: defineTable({
    nome: v.string(),
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_nome", ["nome"]),

  occurrence_types: defineTable({
    nome: v.string(),
    categoria: occurrenceCategoryValidator,
    requer_foto: v.boolean(),
    gravidade_padrao: severityValidator,
    ativo: v.boolean(),
    ...timestampFields,
  }).index("by_nome", ["nome"]),

  occurrences: defineTable({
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
    .index("by_dog", ["dog_id"])
    .index("by_pessoa", ["pessoa_id"])
    .index("by_type", ["occurrence_type_id"])
    .index("by_gravity", ["gravidade"])
    .index("by_bairro", ["bairro_id"])
    .index("by_date", ["data_ocorrencia"]),

  occurrence_photos: defineTable({
    occurrence_id: v.id("occurrences"),
    storage_id: v.id("_storage"),
    descricao: v.optional(v.string()),
    criado_em: v.number(),
    criado_por: v.optional(v.id("users")),
  }).index("by_occurrence", ["occurrence_id"]),

  person_dog_history: defineTable({
    dog_id: v.id("dogs"),
    pessoa_id: v.id("people"),
    inicio: v.number(),
    fim: v.optional(v.number()),
    tipo_inicio: v.string(),
    tipo_fim: v.optional(v.string()),
    occurrence_id_inicio: v.optional(v.id("occurrences")),
    occurrence_id_fim: v.optional(v.id("occurrences")),
  })
    .index("by_dog", ["dog_id"])
    .index("by_pessoa", ["pessoa_id"]),

  notifications: defineTable({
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
    .index("by_user_unread", ["user_id", "lida"])
    .index("by_user_and_created", ["user_id", "criado_em"]),

  audit_logs: defineTable(auditMetadataFields).index("by_created_at", ["created_at"]),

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
    .index("by_status", ["status"])
    .index("by_bairro", ["bairro_id"])
    .index("by_criado_em", ["criado_em"]),

  rescue_requests: defineTable({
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
    .index("by_status", ["status"])
    .index("by_gravity", ["gravidade"])
    .index("by_bairro", ["bairro_id"])
    .index("by_dog", ["dog_id"])
    .index("by_criado_em", ["criado_em"]),

  castration_requests: defineTable({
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
    .index("by_status", ["status"])
    .index("by_status_and_data_agendada", ["status", "data_agendada"])
    .index("by_data_solicitacao", ["data_solicitacao"])
    .index("by_pessoa", ["pessoa_id"])
    .index("by_dog", ["dog_id"]),

  organization_settings: defineTable({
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
    atualizado_em: v.optional(v.number()),
    atualizado_por: v.optional(v.id("users")),
  }),

  services: defineTable({
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: serviceCategoryValidator,
    valor_padrao: v.number(),
    ativo: v.boolean(),
    ...timestampFields,
  }),

  supplies: defineTable({
    nome: v.string(),
    descricao: v.optional(v.string()),
    categoria: supplyCategoryValidator,
    unidade_medida: v.optional(v.string()),
    valor_padrao: v.number(),
    ativo: v.boolean(),
    ...timestampFields,
  }),

  service_appointments: defineTable({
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
    .index("by_date", ["data_atendimento"])
    .index("by_status_and_date", ["status", "data_atendimento"])
    .index("by_dog_and_date", ["dog_id", "data_atendimento"])
    .index("by_person_and_date", ["solicitante_id", "data_atendimento"]),

  medical_records: defineTable({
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
    .index("by_dog_and_date", ["dog_id", "data_atendimento"])
    .index("by_appointment", ["appointment_id"])
    .index("by_date", ["data_atendimento"]),

  adoption_followups: defineTable({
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
    .index("by_due", ["data_prevista"])
    .index("by_status_and_due", ["status", "data_prevista"])
    .index("by_dog_and_due", ["dog_id", "data_prevista"])
    .index("by_adoption_occurrence", ["occurrence_id_adocao"]),
});
