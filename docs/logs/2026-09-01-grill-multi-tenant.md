# Log de decisões — sessão de grill sobre o multi-tenant

**Data:** 01/09/2026 · **Método:** sessão de *grill with docs*
**Artefatos consultados:** `Arquitetura-OOPA-MultiTenant.md` (branch `main`),
`docs/documentacao-casos-de-uso.md` (branch `docs/diagrama-casos-de-uso-tauani`),
`docs/documentacao-diagrama-de-classes.md` (branch `docs/diagrama-de-classe-milena`),
`docs/requisitos-priorizacao.md` (branch `docs/requisitos-priorizacao-pietro`),
`Explicacao_Diagramas.md` (branch `diagramas-componentes-pacotes`),
e o código de referência em `oopa/` (`convex/schema.ts`, `convex/auth.ts`,
`convex/lib/auth.ts`, `convex/permissions.ts`, `convex/testFixtures.ts`).

---

## Contradições encontradas entre os artefatos

Registradas aqui porque cada decisão abaixo resolve uma delas.

| # | Contradição | Onde |
|---|---|---|
| C1 | Cardinalidade usuário↔ONG: UC08 afirma "um usuário pertence a exatamente um tenant" e bloqueia e-mail já vinculado a outra ONG; o diagrama de componentes prevê seletor de organização para quem tem acesso a mais de uma; a arquitetura (2.3.8) recomenda seleção implícita. | UC08 · Componentes 1.3 · Arquitetura 2.3.8 |
| C2 | Roteamento do portal público: componentes fixa `/o/{org}/denuncia`; arquitetura lista três opções sem decidir; UC02 só diz "o portal acessado". | Componentes 1.3 · Arquitetura 2.3.8 · UC02 |
| C3 | Os diagramas de classes modelam o sistema **atual** (single-tenant): não existe classe raiz de organização em nenhuma das cinco visões, e `ConfiguracaoONG` aparece como registro institucional único. | Diagrama de classes (todas as visões) |

---

## D01 — Escopo da etapa de código: apenas o multi-tenant

**Decisão.** O código de `oopa/` é copiado para `OOPA-RPIV/` e a etapa implementa
o isolamento por ONG. RF11 (papéis da pessoa) e RF15 (ocorrência sem animal),
hoje em andamento, ficam como preenchimento para quem terminar a própria fatia
antes do prazo. LGPD (RNF07) permanece *Won't have* nesta etapa.

**Por quê.** É o trabalho de engenharia que a disciplina pede, e ele reverte a
decisão explícita de `oopa/docs/architecture.md` ("uma ONG e uma cidade; não
desenhar multi-tenant até existir requisito real") — o requisito passou a
existir. Consequência direta: **RNF06 deixa de ser *Won't have* e vira *Must
have*, com o enunciado invertido** ("suporte a múltiplas ONGs, com isolamento de
dados entre elas"). O documento de requisitos precisa desse ajuste.

**Nota de dimensionamento.** São 6 pessoas por pelo menos 4 semanas. O
multi-tenant é uma mudança *horizontal* — atravessa quase todo arquivo de
`convex/` em pequenas doses —, o que é o pior formato possível para seis pessoas
trabalharem em paralelo sem conflito de merge. A divisão adotada é: uma
**fundação curta** (tabela `organizations`, tabela `memberships`, builders
`orgQuery`/`orgMutation`, `organization_id` opcional no schema) feita por uma ou
duas pessoas, e só depois **lanes verticais por domínio**, que passam a receber
um `ctx.org` já resolvido:

1. animais + pessoas
2. ocorrências + denúncia pública
3. resgates + castração
4. atendimentos + prontuário
5. catálogos e configurações por ONG
6. provisionamento e administrador da plataforma

O volume não está só no `organization_id`: `bairros`, `occurrence_types` e
`permission_templates` deixam de ser catálogos globais e passam a ser
configuráveis por ONG, e `organization_settings` deixa de ser registro único —
isso é tela nova, não só schema.

---

## D02 — Um usuário pode ter vínculo com várias ONGs (`memberships`)

**Decisão.** O vínculo usuário↔ONG vira uma tabela própria,
`memberships (user_id, organization_id, permissions, ativo)`. As permissões
deixam de morar em `users.permissions` e passam a ser **do vínculo** — a mesma
conta pode ser `manage` numa ONG e `read` em outra. A sessão carrega uma **ONG
ativa**. Quem tem um único vínculo **não vê seletor**: entra direto na sua ONG.
O seletor só aparece para quem tem dois ou mais.

**Resolve** a contradição C1.

**Por quê.**

- **O catálogo de permissões já tem perfis de fora da ONG.** Dos cinco templates
  de `convex/permissions.ts:356-432` — Administrador ONG, Agente Prefeitura,
  Voluntário de Campo, Pet Shop Parceiro, Leitura Restrita — três são parceiros
  externos, exatamente os perfis que plausivelmente atendem mais de uma ONG da
  mesma cidade. Tratá-los como pertencentes a uma ONG só força o modelo.
- **O campo `users.organizacao` já significa outra coisa.** Em
  `convex/testFixtures.ts:20` o agente da prefeitura tem `organizacao:
  "Prefeitura"`: hoje o campo quer dizer *"a que instituição essa pessoa
  pertence"*, não *"de qual ONG são os dados que ela enxerga"*. São dois
  conceitos no mesmo campo, e o multi-tenant precisa separá-los.
- **Duplicar conta por ONG é tecnicamente impossível.** `convex/auth.ts:59-62`
  resolve a conta pelo e-mail com `.unique()`, e o Convex Auth identifica a conta
  pelo e-mail global. Ou é uma conta com um vínculo, ou uma conta com vários —
  não existe meio-termo por duplicação.
- **O custo marginal é baixo.** As 110 chamadas de `getCurrentUser` espalhadas
  por 66 arquivos de `convex/` migram para `orgQuery`/`orgMutation` de qualquer
  forma. O custo extra desta opção — tabela de vínculo, seletor, fluxo de convite,
  testes de troca de ONG — se concentra na lane de auth/permissões/equipe e **não
  toca as lanes de domínio**, que recebem o mesmo `ctx.org` nos dois cenários.

**O que esta decisão obriga a mudar nos documentos existentes:**

- **UC08** — a regra "um usuário pertence a exatamente um tenant" cai. A exceção
  II ("e-mail já vinculado a outro tenant" → impedir) deixa de ser bloqueio e
  vira o cenário alternativo *"convidar conta já existente na plataforma: cria um
  novo vínculo, sem criar conta nova nem pedir nova senha"*.
- **Diagrama de classes — visão 4 (Usuários e Segurança)** — `Usuario` deixa de
  carregar as permissões; entra a classe de vínculo entre `Usuario` e a
  organização, e é ela que carrega as permissões.
- **Diagrama de componentes** — o seletor de organização na SPA fica confirmado,
  com a ressalva de que só é exibido para quem tem mais de um vínculo.

**Ponto de atenção para a implementação.** Trocar de ONG ativa precisa invalidar
o cache do cliente Convex da ONG anterior; caso contrário, dados de uma ONG
podem permanecer em tela após a troca — o que é um vazamento, ainda que
transitório e para alguém autorizado nas duas.

---

## D03 — Administrador da Plataforma: conta sem vínculo, que só provisiona

**Decisão.** O Administrador da Plataforma é uma conta marcada
(`users.platform_admin: true`) **sem nenhuma linha em `memberships`**. Ele acessa
um console próprio, separado da aplicação da ONG, onde pode: criar uma ONG,
convidar o primeiro coordenador dela e suspender/reativar uma ONG. Ele **não lê
nem escreve** animal, pessoa, ocorrência ou qualquer dado de domínio de ONG
alguma.

**Por quê.** Como `orgQuery`/`orgMutation` resolvem a ONG a partir do vínculo do
usuário autenticado, uma conta sem vínculo simplesmente não consegue executar
nenhuma função de domínio — o impedimento é estrutural, não uma checagem que
alguém pode esquecer. Isso torna afirmável o teste de isolamento mais forte que a
suíte pode ter: *nem o administrador da plataforma enxerga dados de domínio*.

**Consequência.** O "papel de suporte cross-tenant" levantado na seção 2.4 da
arquitetura fica **fora do escopo desta etapa**. Suporte técnico que precise olhar
dados de uma ONG passa por um coordenador dela, não pela plataforma.

**Efeito em `bootstrap.ts`.** Hoje ele cria um único admin fixo. Passa a ter dois
papéis distintos: criar o administrador da plataforma (uma vez, no deploy) e,
separadamente, o fluxo repetível de "provisionar ONG + convidar o primeiro
coordenador dela", que é o UC09 e vive no console da plataforma.

---

## D04 — Ciclo de vida da conta e do vínculo

Detalha a D02, que foi reconfirmada depois de discutir quem cria a conta.

**Quem cria o quê.** O e-mail não é criado pelo sistema nem pela ONG — é a caixa
que a pessoa ou a instituição já tem (`agente@prefeitura.gov`). A **conta** é
criada pela **primeira ONG que convidar aquele endereço**, pelo fluxo que já
existe hoje: o coordenador informa e-mail e permissões, o sistema grava `users`
com `ativo: false` mais um `user_invites` com token e prazo, o Resend envia o
link, e **a própria pessoa define a senha** — nenhum coordenador vê ou escolhe
senha (`convex/auth.ts:66-73`).

**O segundo convite** (e-mail que já tem conta) **não cria conta nem pede senha
nova**: cria apenas o vínculo com a ONG que convidou.

| Situação | Hoje (single-tenant) | Com vínculos |
|---|---|---|
| E-mail nunca visto | Cria `users` + convite → pessoa define senha | Cria `users` + vínculo + convite → pessoa define senha |
| E-mail com conta | Recusa por duplicidade | Cria só o vínculo; a pessoa entra com a senha que já usa |

**Privacidade e consentimento no segundo convite.** A tela do coordenador
responde **sempre a mesma coisa** ("convite enviado"), exista conta ou não: a ONG
B não descobre que aquele e-mail já usa a plataforma, nem em quais ONGs — sem
isso, o formulário de convite vira uma ferramenta de sondagem. E o vínculo novo
**nasce pendente**: só passa a valer quando a pessoa aceita pelo link (sem senha
nova). Uma ONG não anexa a conta de alguém que não concordou.

**Separações que decorrem disso:**

- **Desativar a conta ≠ desativar o vínculo.** `users.ativo` diz que a conta
  existe e pode entrar; `memberships.ativo` diz que aquele vínculo vale. Quando
  uma ONG "desativa um usuário", ela desativa **o vínculo dela** — a conta e os
  vínculos com outras ONGs seguem intactos. **Nenhuma ONG pode desativar a
  conta**; só o Administrador da Plataforma (D03).
- **Nome e telefone são da conta**, não do vínculo. A ONG que convida uma conta
  já existente não edita esses dados.
- **`receber_alertas_resgate` passa a ser do vínculo** — ninguém quer alerta de
  resgate de uma ONG em que só tem leitura.
- **`veterinario` continua da conta** — é atributo profissional da pessoa, não
  concessão de uma ONG.
- **Concessão de permissão é sempre local.** Cada ONG define, sozinha, o que
  aquele vínculo enxerga dentro dela; revogar na ONG A não toca o vínculo com a
  ONG B, e a ONG A não fica sabendo que ele existe. O que as ONGs compartilham é
  só a credencial da pessoa — nunca a permissão.

**Impacto em `convex/users.ts`, `convex/emails.ts`, `TeamInvitePage` e
`AcceptInvitePage`:** o convite deixa de ser "criar usuário" e passa a ser
"garantir conta + criar vínculo pendente", com dois textos de e-mail diferentes
(defina sua senha · você foi adicionado a uma nova ONG).

---

## D05 — White label: logo, nome e cor de marca por ONG

**Requisito novo**, trazido nesta sessão e ausente de todos os artefatos
anteriores: cada ONG deve ter "a sua cara".

**Decisão.** `organization_settings` deixa de ser registro único e passa a ter
**uma linha por ONG**, acrescentando uma **cor de marca** aos dados
institucionais que já guarda (razão social, nome fantasia, CNPJ, endereço,
contato, logotipo). A SPA injeta logo, nome e cor no tema ao resolver a ONG
ativa; trocar de ONG ativa troca a identidade visual junto.

**Por quê cabe.** As regras de design do projeto já proíbem cor Tailwind crua e
`#000`/`#fff`: **todo componente já consome token semântico de
`src/index.css`**. Personalizar é sobrescrever variável de tema, não tocar
componente. É a diferença entre uma lane de trabalho e uma reescrita de UI.

**Restrição de acessibilidade.** A cor de marca é um **matiz**, não uma paleta: o
sistema deriva dele a rampa de tokens preservando os contrastes atuais. Sem isso,
uma ONG consegue configurar um tema ilegível — e o cenário de uso é campo, sob
sol, que é a razão do tema claro por padrão em `DESIGN.md`.

**O que muda nos documentos:** **RNF05** deixa de dizer que a identidade
"Caramelo" é única e passa a dizer que ela é o **tema padrão da plataforma**,
personalizável por ONG em logo, nome e cor de marca. `DESIGN.md` (em `oopa/`)
descreve hoje uma identidade fixa e precisa da mesma ressalva quando o código for
copiado.

**Fora desta etapa:** paleta completa/tipografia configuráveis, e domínio ou
subdomínio próprio por ONG.

---

## D06 — Parceiro é conta com vínculo, não entidade

**Constatação no código.** "Pet Shop Parceiro" **não é uma entidade do sistema**.
É apenas o nome de um modelo de permissões (`convex/permissions.ts:413`) — um
conjunto pronto de níveis por módulo. Não existe tabela de parceiros nem de pet
shops: uma busca por `partner`/`parceiro`/`petshop` em todo o `convex/` e em
`src/` acerta unicamente esse rótulo. O mesmo vale para "Agente Prefeitura".

**Consequência para a multiplicidade ONG↔parceiro**, levantada nesta sessão: ela
já é `0..N` de graça, sem nenhuma mudança de modelo.

- ONG sem nenhum pet shop → nenhum vínculo com esse perfil (caso normal, não exceção).
- ONG com três pet shops → três vínculos independentes, concedidos e revogados
  separadamente.
- O mesmo pet shop com vínculo em várias ONGs → é exatamente a D02.

**Decisão.** **Não** modelar instituição parceira. O parceiro continua sendo uma
conta com vínculo. Permissão é por pessoa e a auditoria registra quem agiu, não
por qual empresa — uma entidade `InstituicaoParceira` seria abstração sem uso
nesta etapa, contra o princípio de simplicidade do próprio projeto.

**Efeito no diagrama de classes:** a visão 4 (Usuários e Segurança) **não deve
criar classe `PetShop` nem `InstituicaoParceira`**. O parceiro é um `Usuario`
ligado à organização por um vínculo.

**Lacuna conhecida, aceita:** o sistema não sabe que dois vínculos vieram do mesmo
pet shop; não dá para listar "os parceiros desta ONG" nem revogar todos os
acessos de um parceiro de uma vez. Reavaliar se "gerenciar parceiros" virar
requisito da ONG.

---

## D07 — Portal público resolve a ONG pelo slug na rota

**Decisão.** `organizations` ganha um **slug único**, e o portal público passa a
viver em `/o/{slug}/denuncia`. A URL é a **única** coisa que carrega o tenant
nessa porta — não há login, não há sessão, não há vínculo para consultar. O
backend resolve `slug → organization_id` antes de gravar a denúncia, e o portal
já abre com logo, nome e cor daquela ONG (D05). Cada ONG divulga o próprio link.

**Resolve** a contradição C2, confirmando o que o diagrama de componentes já
havia fixado e fechando a lista de três opções em aberto da arquitetura (2.3.8).

**Por quê.** Não depende de DNS nem de certificado por tenant, cabe na estrutura
de rotas atual e é a única opção que preserva o white label na porta de entrada
mais visível do sistema. Um portal único com escolha de ONG transferiria ao
denunciante uma decisão que ele não tem como tomar bem — e escolha errada grava a
denúncia no tenant errado.

**Regras.**

- Slug inexistente ou ONG suspensa → página de erro. **Nunca** exibir formulário
  sem ONG resolvida: uma denúncia sem tenant não tem onde ser gravada.
- A raiz pública **não lista** as ONGs da plataforma. Com white label, cada ONG
  se apresenta como o próprio sistema, não como item de um catálogo.
- O slug é imutável depois de criado (é o que está impresso em cartaz e na bio) —
  trocá-lo quebra links já divulgados.
- `publicReports.create` continua **sem autenticação**, mas passa a exigir o slug
  e a recusar ONG inativa.

**Aberto para o futuro:** subdomínio por ONG (`opaa.oopa.app`) fica fora desta
etapa, e nada impede adotá-lo depois — o slug já seria o subdomínio.

---

## D08 — Cópia acadêmica: o schema já nasce multi-tenant

**Decisão.** `OOPA-RPIV` recebe o código de `oopa/` e roda em **deployment Convex
próprio, com base vazia**. Não há dados de produção para preservar e o resultado
não é mesclado de volta em `felipedresch/oopa`.

Consequência direta: **`organization_id` nasce obrigatório** e os índices já
nascem compostos (`organization_id` como primeira coluna).

**O que isso elimina da estratégia de migração da arquitetura (2.5):**

| Etapa da 2.5 | Destino |
|---|---|
| 2 — campo opcional + backfill dos registros existentes | eliminada (base vazia) |
| 3 — índices novos convivendo com os antigos | eliminada (não existem índices antigos) |
| 6 — tornar `organization_id` obrigatório depois | eliminada (já nasce assim) |
| 10 — remover os índices globais antigos | eliminada |

Continuam valendo, reordenadas: criar `organizations` e `memberships`, adaptar
`getCurrentUser` para resolver a ONG da sessão, criar os builders
`orgQuery`/`orgMutation`, migrar as listagens para os índices compostos, adaptar
convites e bootstrap, adaptar o frontend e escrever a suíte de isolamento.

**Por quê.** A migração incremental existe para manter a OPAA funcionando durante
a transição — sem sistema em produção, ela vira cerimônia, e cobra o preço de um
schema ambivalente (campo ora opcional, ora obrigatório) por semanas, que é
justamente onde nascem os bugs de vazamento. O esforço poupado vai para os testes
de isolamento, que são o que de fato prova o trabalho.

**O seed de desenvolvimento cria duas ONGs**, com dados distintos — não é
conveniência, é pré-condição da suíte de isolamento: sem uma segunda ONG não há
como afirmar que a primeira não a enxerga.

**Efeito nos documentos:** a seção 2.5 da arquitetura descreve uma estratégia
que esta etapa não executa. Ela deve ser mantida (é a resposta correta para
migrar o sistema real da OPAA um dia) com uma nota dizendo que o trabalho de RP
IV parte de base vazia e por isso pula as etapas acima.

---

## D09 — Catálogos por ONG, com semente no provisionamento

**Decisão.** `occurrence_types`, `permission_templates` e `bairros` deixam de ser
listas globais e passam a ser **por ONG** (ganham `organization_id`). No
provisionamento (UC09):

- **Tipos de ocorrência** e **modelos de permissão** são **copiados** para a ONG
  nova a partir da semente da plataforma, como ponto de partida **editável**. São
  vocabulário comum a qualquer ONG de proteção animal, e sem eles ninguém
  registra ocorrência no primeiro dia.
- **Bairros** começam **vazios** — dependem da cidade e não existe padrão
  possível. Cadastrá-los é a primeira tarefa do coordenador no onboarding.

**Copiar, não referenciar.** A ONG recebe uma cópia própria dos registros; editar
ou desativar um tipo de ocorrência na ONG A não toca a ONG B, e a semente da
plataforma não é fonte viva de nada depois do provisionamento. Uma semente
compartilhada faria a plataforma ditar vocabulário de domínio para todas as ONGs
— exatamente o que o multi-tenant deve evitar.

**O que *não* vira dado por ONG.** O `PERMISSION_CATALOG` (a lista de permissões
finas: `dogs.change_status`, `occurrences.create_legal` etc.) e os níveis
`none/read/write/manage` continuam sendo **código**, únicos na plataforma. O que
cada ONG customiza é a **combinação** dessas permissões em modelos — não o
catálogo em si. Distinção que a arquitetura (2.3.4) já sustenta: permissão
responde "o quê", o vínculo responde "onde".

**Trabalho que isso cria** (a lane de catálogos e configurações): as telas de
tipos de ocorrência, bairros e modelos de permissão passam a operar sobre dados
da ONG ativa, e `organization_settings` deixa de ser registro único, ganhando a
cor de marca da D05.

---

## D10 — Isolamento em duas camadas: builders + RLS de aplicação

**Decisão.** Implementar os **dois** mecanismos do `convex-helpers`, em camadas:

1. **`orgQuery` / `orgMutation`** (customFunctions) — resolvem a ONG ativa a
   partir do vínculo do usuário autenticado e injetam `ctx.org`, `ctx.user` e
   `ctx.membership` **antes** do handler rodar. Nenhuma função de domínio pode
   ser escrita sem contexto de ONG: o tipo não fecha.
2. **`wrapDatabaseReader` / `wrapDatabaseWriter`** — regra por tabela, checada a
   cada `db.get`, `db.query`, `db.patch` e `db.insert`, escrita uma única vez.

**Por quê os dois.** Eles cobrem vazamentos diferentes: o builder pega "esqueci de
filtrar na listagem"; o wrapper pega "recebi um `_id` de outra ONG e fiz `db.get`
nele" — o vazamento mais sutil, e o mais provável num sistema em que quase toda
tela abre uma ficha por id. Implementar só metade enfraquece a própria
justificativa da arquitetura (2.2.4) para ter permanecido no Convex em vez de
migrar para Postgres com RLS nativa: o argumento foi que a garantia é
*estrutural*, não disciplinar.

**Regra de código que decorre disso:** depois da fundação, **nenhum arquivo de
domínio importa `query`/`mutation` puros do Convex** — só `orgQuery`/`orgMutation`.
As exceções são poucas e explícitas: autenticação, portal público
(`publicReports.create`, que resolve a ONG pelo slug — D07) e o console da
plataforma (D03). Vale uma regra de ESLint proibindo o import direto nos arquivos
de domínio; é mais barato que revisar em code review.

**Candidato a ADR.** Decisão cara de reverter, atravessa todo o backend, e é
fruto de um trade-off real (Convex + isolamento na aplicação × Postgres/Supabase
com RLS nativa). O racional completo está na Parte 2 da arquitetura, seções
2.2.1–2.2.4.

---

## D11 — Quais tabelas ficam fora do `organization_id`

A arquitetura (2.3.2) diz "quase toda tabela ganha `organization_id`". O "quase"
são **três** tabelas, e mais a nova `memberships`:

| Tabela | Escopo | Por quê |
|---|---|---|
| `users` | **global** | É a conta. A pessoa existe antes e independentemente de qualquer ONG (D04); o vínculo é que pertence à ONG. |
| `password_reset_tokens` | **global** | Segue a conta, não a ONG. Redefinir senha não é ação dentro de uma ONG. |
| `ocr_logs` | **global** | Telemetria técnica do reconhecimento de microchip (sucesso, confiança, código de falha). Não carrega dado de domínio. |
| `memberships` (nova) | **ponte** | Carrega `organization_id` por natureza — é ela que define o escopo dos demais. |

**Todas as outras ganham `organization_id`**, incluindo duas que mereciam nota:

- **`notifications`** — hoje escopada só por `user_id`. Com a D02 isso passa a ser
  um vazamento de contexto: uma conta com dois vínculos veria as notificações das
  duas ONGs na mesma lista, sem saber de qual veio cada uma — e um alerta de
  resgate revelaria atividade de uma ONG dentro do contexto da outra. Os índices
  `by_user_unread` e `by_user_and_created` passam a incluir a organização.
- **`audit_logs`** — o índice `by_created_at` vira composto
  `(organization_id, created_at)`. A trilha de auditoria de uma ONG jamais pode
  ser visível para outra, nem agregada (arquitetura 2.3.7).

**`dog_photos` e `occurrence_photos`** ganham o campo também. Elas são escopadas
indiretamente pelo `dog_id`/`occurrence_id`, mas o campo direto é o que permite à
regra do `wrapDatabaseReader` (D10) decidir sem precisar carregar o documento pai
a cada acesso — e a emissão de URL assinada em `convex/lib/storage.ts` passa a
validar a ONG do recurso antes de assinar (arquitetura 2.3.6).

---

## D12 — Plano de trabalho: fundação, depois seis lanes verticais

**Fundação** (2 pessoas, primeiros dias — bloqueia todas as lanes):

- Tabelas `organizations` e `memberships`.
- `organization_id` e índices compostos em todas as tabelas da D11.
- Builders `orgQuery`/`orgMutation` e `wrapDatabaseReader`/`Writer` (D10).
- `getCurrentUser` resolvendo a ONG ativa a partir do vínculo.
- Seed de desenvolvimento com **duas** ONGs (D08) e o harness de testes de
  isolamento.
- Regra de ESLint proibindo `query`/`mutation` puros nos arquivos de domínio.

**Lanes** (uma pessoa cada, depois da fundação):

| # | Lane | Entrega |
|---|---|---|
| 1 | Auth, equipe e vínculos | Convite de conta existente, aceite, seletor de ONG, permissões no vínculo, desativar vínculo ≠ conta (D02, D04) |
| 2 | Plataforma e marca | Console do admin, provisionar/suspender ONG, slug, semente de catálogos, `organization_settings` por ONG + white label (D03, D05, D07, D09) |
| 3 | Animais e pessoas | `dogs`, `people`, fotos, `person_dog_history`, microchip, URL assinada validando ONG |
| 4 | Ocorrências e adoções | `occurrences`, retificação, `adoption_followups`, cron |
| 5 | Campo | Portal `/o/{slug}/denuncia`, triagem, resgates, castração |
| 6 | Clínica e configuração | Atendimentos, prontuário, catálogos por ONG, relatórios, busca, calendário |

**Cada lane escreve os próprios testes de isolamento** — ONG A não lê, não lista
e não altera nada da ONG B — sobre o harness comum da fundação. Não existe lane
de "testes"; sem eles a lane não está pronta.

**Enquanto a fundação não está de pé**, as outras quatro pessoas **corrigem os
artefatos de documentação**. As decisões desta sessão invalidaram parte do que já
está escrito, e essa correção precisa acontecer antes da entrega de qualquer
forma — fazê-la agora tira o gargalo do caminho crítico.

### Correções pendentes na documentação

| Artefato | O que corrigir | Decisão |
|---|---|---|
| `docs/documentacao-casos-de-uso.md` (UC08) | Cai "um usuário pertence a exatamente um tenant"; a exceção II deixa de bloquear e-mail já vinculado e vira o cenário de convite de conta existente, com resposta idêntica e aceite | D02, D04 |
| `docs/documentacao-casos-de-uso.md` (UC09) | Admin da plataforma não enxerga dados de domínio; provisionar passa a semear catálogos e definir o slug | D03, D07, D09 |
| `docs/documentacao-casos-de-uso.md` (UC02) | O portal resolve a ONG pelo slug da rota; slug inválido ou ONG suspensa → erro | D07 |
| `docs/documentacao-diagrama-de-classes.md` + 5 imagens | Modelam o sistema **atual**, sem organização: falta a classe raiz do tenant e o vínculo; as permissões saem de `Usuario`; `ConfiguracaoONG` deixa de ser registro único; **não** criar classe de pet shop ou instituição parceira | C3, D02, D05, D06 |
| `docs/requisitos-priorizacao.md` (RNF06) | Deixa de ser *Won't have* e inverte de enunciado: "suporte a múltiplas ONGs com isolamento de dados" vira *Must have* | D01 |
| `docs/requisitos-priorizacao.md` (RNF05) | "Caramelo" deixa de ser identidade única e vira tema padrão, personalizável por ONG em logo, nome e cor | D05 |
| `docs/requisitos-priorizacao.md` | Entram os RF novos desta sessão: provisionar ONG, suspender ONG, seletor de ONG, convite de conta existente, catálogos por ONG, marca por ONG | D02–D09 |
| `Arquitetura-OOPA-MultiTenant.md` (2.3.3, 2.3.8) | A cardinalidade passa a ser vínculo N:N e o roteamento fica decidido (slug); hoje o documento recomenda o oposto em ambos | D02, D07 |
| `Arquitetura-OOPA-MultiTenant.md` (2.5) | Manter a estratégia de 10 etapas como resposta para migrar o sistema real, com nota de que RP IV parte de base vazia e pula as etapas 2, 3, 6 e 10 | D08 |
| `Explicacao_Diagramas.md` | Confirmar o seletor de organização, com a ressalva de que só aparece para quem tem mais de um vínculo | D02 |

### Consolidação das branches

Nenhum artefato está consolidado: `develop` tem apenas uma versão anterior dos
casos de uso, e os quatro documentos mais recentes vivem em branches separadas
que nunca foram mescladas. Antes de copiar o código, as branches
`docs/diagrama-casos-de-uso-tauani`, `docs/diagrama-de-classe-milena`,
`docs/diagrama-sequencia-izabel`, `docs/requisitos-priorizacao-pietro` e
`diagramas-componentes-pacotes` precisam ser mescladas em `develop`, junto com o
`Arquitetura-OOPA-MultiTenant.md` que hoje só existe em `main`.

---

## Q01 — Em aberto: transferência de animal entre ONGs

**Não decidido nesta sessão.** Levado para conversa com os demais integrantes.

**O que está em jogo.** `dogs.status_atual` já aceita `transferido`
(`convex/domainValidators.ts:20`), mas a única transferência implementada hoje é
de **tutor para tutor**, entre pessoas (`convex/adoptions.ts:284`) — nada no
código atribui esse status. Com várias ONGs, a palavra passa a sugerir outra
coisa: o animal saiu desta ONG e foi para outra.

**As opções levantadas:**

- **Não existe transferência entre ONGs.** `transferido` continua significando
  "saiu dos cuidados desta ONG", sem destino rastreado; a ONG de destino cadastra
  o animal do zero. Move o animal entre ONGs implicaria copiar cadastro, fotos,
  ocorrências e prontuário atravessando a fronteira de isolamento — a única
  operação que a atravessaria de propósito, logo na etapa que existe para
  prová-la intacta.
- **Existe, com aceite das duas ONGs.** O animal muda de `organization_id`
  levando o histórico. Realista — ONGs de fato repassam animais entre si — mas
  exige decidir o que atravessa (ocorrências imutáveis? prontuário? as pessoas
  ligadas a elas?) e abre um caminho legítimo entre tenants que a suíte de
  isolamento passa a ter que tratar como exceção.
- **Não existe, e o status sai do catálogo.** Tira a ambiguidade do modelo, ao
  custo de mexer no catálogo de estados por causa de uma discussão de
  multi-tenant.

**Impacto se ficar para depois:** nenhum bloqueio para a fundação nem para as
lanes 1, 2, 5 e 6. Afeta a lane 3 (animais e pessoas) apenas se a resposta for
"existe" — nesse caso é escopo novo, não ajuste.
