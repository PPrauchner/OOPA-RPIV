# Grill — DDD, Cadeia de Responsabilidade e mapeamento objeto-relacional

Início: 2026-11-16 19:27

Tema: analisar a aplicação de DDD, Cadeia de Responsabilidade e mapeamento
objeto-relacional (ORM) na refatoração do OOPA, a partir do que já foi
decidido nos PRDs #130 (objetos de valor, entidades, `DataValidator`) e #147
(Controller → Validator → Repository).

## P1 — Origem do pedido

**P:** De onde vem o pedido de DDD, e o que ele acrescenta ao #130/#147? É uma demanda nova do professor ou uma iniciativa do grupo para nomear o que já existe?

**R:** Demanda nova do professor, sem anotações. Ele pediu DDD explicitamente.

## P2 — Alcance do DDD

**P:** Que DDD o grupo vai entregar: tático, estratégico ou os dois? Introduzir agregados obriga a rever o molde da fatia 0 (repository por agregado, não por tabela)?

**R:** Sim, tático com agregados explícitos + estratégico leve (mapa de contextos só na documentação, sem separar o código por contexto). Domain Events ficam fora. O grupo aceita rever o molde da fatia 0.

## P3 — Mais de um agregado por mutation

**P:** Uma mutation pode alterar mais de um agregado? A adoção hoje escreve ocorrência, histórico pessoa ↔ animal, situação do animal e acompanhamento numa só transação. Opções: (A) um agregado por transação, com eventos; (B) agregados maiores; (C) agregados pequenos coordenados por um Application Service na mesma transação do Convex.

**R:** C. Os agregados ficam pequenos, referenciam outros agregados por ID e têm um repository por raiz. O controller coordena vários agregados na mesma transação do Convex. É um desvio consciente da regra "um agregado por transação" de Vernon, e vai ser registrado em ADR (0004).

## P4 — Organization e OrganizationProfile

**P:** `Organization` e `OrganizationProfile` (tabelas `organizations` e `organization_settings`, relação 1:1) são um agregado só?

**R:** Sim. Um agregado só, com raiz `Organization`. `OrganizationProfile` continua entidade interna (tabela própria, `fromDocument`/`toDocument` próprios), mas há um único `OrganizationRepository`. A alteração do perfil passa pela raiz. A regra 5 do #147 passa a ser lida como "uma entidade por tabela, um repository por agregado". Isso muda o molde da fatia 0 (#148/PR #149).

## P5 — Histórico pessoa ↔ animal no agregado Dog

**P:** O histórico pessoa ↔ animal (`person_dog_history`) pertence ao agregado `Dog`? Invariantes: no máximo um histórico vigente por animal, e `dogs.pessoa_atual_id` espelha o vigente.

**R:** Sim. O histórico vira entidade interna de `Dog`, e as invariantes passam a ser garantidas pela raiz (`transferTo`, `release`). As leituras de tela consultam o repository direto, sem montar o agregado. `dog_photos` fica fora do agregado.

## P6 — Termo para a ligação pessoa ↔ animal

**P:** O `CONTEXT.md` usava "vínculo" para `memberships` (usuário ↔ ONG) e também para `person_dog_history` (pessoa ↔ animal), embora afirme que pessoa não tem vínculo. Qual é o termo canônico para a ligação pessoa ↔ animal?

**R:** **Guarda** (código: `custody`). Termos derivados: guarda vigente, histórico de guarda e guardião. "Vínculo" fica reservado para `memberships`. Os métodos do agregado são `dog.transferCustody` e `dog.endCustody`. O schema não muda. O `CONTEXT.md` foi atualizado.

## P7 — Efeito da ocorrência no animal

**P:** Onde mora a regra "efeito da ocorrência no animal" (Adoção → `adotado` + nova guarda, Óbito → `falecido` etc.), que hoje está em `applyHistoryForOccurrence` e é chamada por `occurrences.ts` e `adoptions.ts`? (A) Domain Service puro; (B) método em `Dog`. E a interface «service» do #147 deve ser renomeada para não colidir com Domain Service?

**R:** A. Fica um Domain Service puro (`OccurrenceEffectOnDog`) na camada de Domínio. A interface «service» do #147 passa a se chamar `<Entidade>Writer`, e "Service" fica reservado para o sentido de DDD. Isso mexe nos PRs abertos (#149, #156, #158). A escolha do efeito pelo **nome** do tipo, e não pela categoria, vira issue separada (lacuna de regra, fora do escopo).

## P8 — Agregado Occurrence e imutabilidade

**P:** Como fica o agregado `Occurrence`, e como a imutabilidade aparece nele? As fotos só são inseridas na criação (create, adoção, conversão de denúncia).

**R:** O agregado `Occurrence` é `occurrences` + `occurrence_photos`. A imutabilidade vira estrutura: o `OccurrenceWriter` só tem `save`, sem `update`, e a entidade não tem métodos que alterem estado. A retificação é uma fábrica (`Occurrence.rectify(original, correção)`) que devolve uma nova instância ligada por `original_id`. A adoção continua sendo uma `Occurrence`, com o objeto de valor `AdoptionTerms` no lugar do `adoption_payload`. A conversão de denúncia é o controller coordenando `PublicReport` e `Occurrence` (caso C da P3).

## P9 — Prontuário no agregado ServiceAppointment

**P:** O prontuário (`medical_records`) é parte do agregado `ServiceAppointment`? Ele só nasce e muda na conclusão de um atendimento clínico, no máximo um por atendimento.

**R:** Sim. `ServiceAppointment` = `service_appointments` + `medical_records`. A raiz carrega a máquina de estados (`complete`, `cancel`) e a invariante "no máximo um prontuário, só para tipo clínico". Objetos de valor novos: `AppointmentItem`, `Money` e `VitalSigns`. A notificação de microchip pendente e o registro de anexos ficam no controller. Prontuários antigos sem `appointment_id` ficam acessíveis só por leitura. `valor_total` já é calculado no servidor (`subtotal - desconto`, `appointments.ts:640`): a fatia só encapsula esse cálculo na raiz, sem mudar a regra.

## P10 — Mapeamento objeto-relacional (decidido pela recomendação)

**P:** Como entra o mapeamento objeto-relacional? `project-constraints.md` proíbe introduzir ORM, e o Convex é um banco de documentos.

**R:** Sem biblioteca de ORM. O mapeamento é um **Data Mapper escrito à mão** (Fowler, PoEAA): cada entidade tem `fromDocument`/`toDocument`, e o repository do agregado é o único que traduz entre agregado e documentos, inclusive as entidades internas em tabelas próprias (perfil da ONG, histórico de guarda, fotos da ocorrência, prontuário). Para a ponte com o vocabulário relacional: tabela ↔ entidade, `v.id(...)` ↔ chave estrangeira (referência entre agregados por ID), objeto de valor achatado em colunas (`Address` → `endereco_*`) ↔ *Embedded Value*, lista embutida (`servicos[]`) ↔ *Serialized LOB*. Registrado em ADR (0005).

## P11 — Mapa de contextos (decidido pela recomendação)

**P:** Qual é o mapa estratégico, só na documentação?

**R:** Três contextos delimitados, num único deploy Convex e sem separar o código: **Plataforma** (ONGs e administração), **Gestão da ONG** (núcleo) e **Portal público** (denúncia anônima), mais o subdomínio genérico de **Identidade e acesso** (usuários, vínculos, permissões). Dentro da Gestão da ONG: núcleo = animal, guarda, ocorrência, adoção e alerta de risco; suporte = veterinário, castração, resgate, acompanhamento e catálogos; genérico = notificações, auditoria e arquivos.

## Encerramento

O usuário seguiu todas as recomendações e pediu um PRD de refatoração a partir do que foi decidido nesta sessão.
