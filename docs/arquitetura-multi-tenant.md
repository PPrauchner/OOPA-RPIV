# OOPA — Arquitetura do sistema e proposta de evolução para multi-tenant

Documento técnico — parceria com a ONG OPAA · RP4 · Agosto de 2026

Parte 1: como a arquitetura atual está desenhada e por quê. Parte 2: o que muda para suportar múltiplas ONGs.

---

## Parte 1 — A arquitetura atual: como está e por que está assim

Esta seção descreve a arquitetura do sistema OOPA exatamente como ela existe hoje no repositório, com base em `docs/sistema/architecture.md`, no schema do banco (`convex/schema.ts`), no módulo de permissões (`convex/permissions.ts`), nas rotas do frontend (`src/app/routes.tsx`) e na organização real dos arquivos do projeto. Nenhum código foi alterado para a produção deste documento — é um retrato do estado atual.

### 1.1 Visão geral e stack

O OOPA é uma SPA (aplicação de página única) mobile-first construída com Vite, React e TypeScript, estilizada com Tailwind CSS v4 e componentes shadcn/ui versionados no próprio repositório. O backend inteiro roda sobre o Convex: banco de dados, funções de leitura e escrita, autenticação, tempo real e jobs agendados são todos fornecidos pela mesma plataforma, sem um servidor de aplicação separado. Testes de unidade e componente usam Vitest e Testing Library; testes end-to-end usam Playwright; ESLint e Prettier mantêm o padrão de código.

- **Por que essa escolha:** concentrar banco, funções, autenticação e tempo real em uma única plataforma (Convex) elimina a necessidade de montar e manter um backend próprio, um ORM, um sistema de autenticação e uma camada de sincronização em tempo real separadamente — decisão coerente com o tamanho da equipe (projeto acadêmico com prazo fixo) e com o princípio de simplicidade adotado desde o início.

### 1.2 Princípios de arquitetura declarados no projeto

O arquivo `docs/sistema/architecture.md` registra formalmente os princípios que orientam toda decisão técnica do projeto:

> "Mobile-first, responsivo, sem app nativo e sem funcionamento offline."

> "Uma ONG e uma cidade; não desenhar multi-tenant até existir requisito real."

> "Convex é a única camada backend: banco, queries, mutations, actions, auth, realtime e jobs."

> "Frontend deve ser uma SPA Vite/React com shadcn/ui versionado no repositório."

> "Toda regra de permissão deve ser validada no backend, mesmo quando a UI já esconder a ação."

Esses cinco princípios explicam praticamente todas as decisões estruturais descritas a seguir — em especial o segundo, que é o ponto central deste documento: o sistema foi deliberadamente desenhado para servir a uma única ONG, em uma única cidade, e essa é hoje uma restrição arquitetural explícita, não uma limitação acidental.

### 1.3 Organização de pastas e camadas

A estrutura de diretórios segue exatamente as camadas descritas em `docs/sistema/architecture.md`:

```
src/app             Composição global, providers, rotas e bootstrap
src/components      Componentes de domínio reutilizáveis
src/components/ui   Componentes shadcn adicionados via CLI
src/lib             Utilitários puros compartilhados
convex              Schema, queries, mutations, actions e jobs
docs                Decisões e referências de produto
e2e                 Fluxos Playwright
```

Dentro de `convex/` não há subpastas por módulo de negócio — os arquivos são organizados por domínio, um arquivo por entidade principal (`dogs.ts`, `people.ts`, `occurrences.ts`, `adoptions.ts`, `notifications.ts`, `permissionTemplates.ts`, `users.ts`, `bairros.ts`, `occurrenceTypes.ts`, `audit.ts`, `ocr.ts`, `exports.ts`, `bootstrap.ts`), cada um reunindo suas próprias queries, mutations e, quando necessário, actions. Uma pasta `convex/lib/` concentra utilitários compartilhados entre esses domínios, como autenticação (`lib/auth.ts`), paginação (`lib/pagination.ts`), armazenamento (`lib/storage.ts`) e regras específicas de um domínio que são reaproveitadas em mais de um arquivo (`lib/dogs.ts`).

- **Por que está assim:** organizar por domínio (e não por camada técnica genérica, como "controllers"/"services"/"repositories") mantém cada arquivo do tamanho de um recurso de negócio inteiro, o que é o padrão recomendado pelo próprio Convex e reduz a distância entre "onde procuro a regra de X" e "onde ela está escrita".

#### 1.3.1 "Em camadas" e "Convex" não são a mesma coisa

Vale separar dois conceitos que parecem competir, mas não competem: arquitetura em camadas é um padrão de organização de código — separar por responsabilidade (apresentação, negócio, acesso a dados, banco) para que cada parte possa mudar sem quebrar as outras. Convex é uma tecnologia — uma plataforma que empacota banco de dados, execução de funções de servidor, autenticação e tempo real num produto só. O OOPA é, sim, organizado em camadas; o que é particular do Convex é como duas dessas camadas — negócio e acesso a dados — ficam fundidas dentro dele, como o quadro abaixo mostra.

#### 1.3.2 Mapa de camadas do OOPA

| Camada | Responsabilidade | Onde está no repositório |
|---|---|---|
| Apresentação | Telas, navegação, composição da interface. | `src/app` (rotas, layouts, providers), `src/components`, `src/components/ui` |
| Utilitários de frontend | Funções puras reaproveitadas pela interface (formatação, validação de formulário etc.). | `src/lib` |
| Negócio + acesso a dados (fundidas pelo Convex) | Regras de cada domínio (validar, calcular, decidir) e leitura/escrita no banco, na mesma função. | `convex/dogs.ts`, `people.ts`, `occurrences.ts`, `adoptions.ts`, `notifications.ts`, `permissionTemplates.ts`, `users.ts`, `bairros.ts`, `occurrenceTypes.ts`, `audit.ts`, `ocr.ts`, `exports.ts`, `bootstrap.ts` |
| Utilitários de backend compartilhados | Autenticação, paginação, armazenamento e regras reaproveitadas entre domínios. | `convex/lib` (`auth.ts`, `pagination.ts`, `storage.ts`, `dogs.ts`) |
| Persistência | O banco de dados em si: onde os documentos ficam gravados. | Não é um arquivo do repositório — é gerenciado internamente pelo Convex; o schema (`convex/schema.ts`) só descreve seu formato. |

*Cada camada do sistema e os arquivos/pastas que a implementam.*

#### 1.3.3 O que o Convex funde, comparado a uma arquitetura em camadas clássica

Numa arquitetura em camadas (n-tier) tradicional — por exemplo, um backend Node/NestJS ou Java/Spring — a camada de negócio chama uma camada de acesso a dados (um repositório ou DAO), que por sua vez fala com o banco através de um driver ou ORM. Essa separação existe para que, se um dia o banco mudar (de Postgres para MySQL, por exemplo), só a camada de acesso a dados precise mudar — a lógica de negócio nem percebe.

No Convex isso não existe como uma peça separada e substituível: uma função como a que registra um cão em `dogs.ts` já lê e grava direto em `ctx.db`, que é o próprio banco do Convex. Não há um repositório no meio porque o banco é parte da própria plataforma — a camada de negócio e a de acesso a dados estão fundidas em uma única função.

- **Isso é um erro de arquitetura?** Não. É uma troca consciente, do mesmo tipo que qualquer equipe faz ao escolher um "backend-as-a-service" (Convex, Firebase, Supabase, AWS Amplify): abre-se mão de portabilidade e de uma camada de persistência intercambiável em troca de muito menos infraestrutura para escrever e manter, tipagem ponta a ponta entre frontend e backend, e tempo real sem esforço extra. Para uma equipe pequena com prazo definido — o caso do RP4 —, essa costuma ser uma troca boa.
- **Qual é o custo real, então:** não é "falta de camadas" — o sistema tem camadas, como o mapa acima mostra. O custo real é o vendor lock-in: fica mais caro trocar de banco ou de provedor de backend depois, porque negócio e persistência estão coladas. Foi exatamente esse ponto que pesou na comparação Convex-versus-Postgres da seção 2.2 — e a conclusão ali foi que, no estágio atual do projeto, esse custo vale a pena pagar em troca da velocidade de entrega.

### 1.4 Modelo de dados

O schema (`convex/schema.ts`) define um único banco lógico, compartilhado por todo o sistema, sem qualquer coluna ou conceito de "organização" ou "tenant" em nenhuma tabela. As entidades principais são:

- `users` — conta de acesso ao sistema (nome, e-mail, telefone, permissões, se é veterinário, se recebe alertas de resgate). Estende a tabela padrão de usuários do Convex Auth.
- `user_invites` e `password_reset_tokens` — convite de acesso e redefinição de senha, cada um com token e expiração.
- `permission_templates` — perfis de permissão reutilizáveis (ex.: "Administrador ONG", "Voluntário de Campo").
- `dogs` e `dog_photos` — cadastro de animais e suas fotos.
- `people` — cadastro de pessoas (tutores, denunciantes, solicitantes), com CPF/RG.
- `bairros` — lista de referência de bairros da cidade atendida.
- `occurrence_types` e `occurrences` (com `occurrence_photos`) — tipos de ocorrência e o registro imutável de cada ocorrência.
- `person_dog_history` — histórico de vínculo entre pessoa e animal ao longo do tempo.
- `notifications`, `audit_logs` e `ocr_logs` — notificações internas, trilha de auditoria e log técnico de leituras de OCR.

Praticamente todo índice de busca do sistema é global: `email` e `by_active` em `users`; `by_microchip` em `dogs`; `by_cpf` e `by_rg` em `people`; `by_created_at` em `audit_logs` e `ocr_logs`. Isso só é seguro hoje porque existe apenas uma ONG usando a base — um microchip, um CPF ou um e-mail são únicos no sistema inteiro porque o sistema inteiro pertence a uma única organização.

- **Por que está assim:** sem a exigência de multi-tenant, adicionar uma coluna de organização em cada tabela seria complexidade especulativa (violaria o princípio YAGNI — "You Aren't Gonna Need It" — citado implicitamente na própria decisão de arquitetura). Isso também é coerente com o que foi fechado com o cliente: o requisito não-funcional RNF06 da priorização deste projeto ("Suporte a uma única ONG e cidade — sem multi-tenant") foi classificado como Won't have por decisão explícita, não por esquecimento.

### 1.5 Autenticação

A autenticação usa o pacote `@convex-dev/auth` com o provedor de senha (Password). O cadastro por autoatendimento (signUp) é explicitamente bloqueado no código — só é possível entrar no sistema completando um convite (accept-invite) que já existe como registro em `users` com `ativo: false` até a ativação. O fluxo de criação de conta (`createOrUpdateUser` em `convex/auth.ts`) busca o usuário convidado pelo e-mail e ativa a conta; não existe caminho de auto-registro. O primeiro administrador do sistema é criado por um script de bootstrap (`convex/bootstrap.ts`) que lê variáveis de ambiente (`BOOTSTRAP_ADMIN_EMAIL`/`BOOTSTRAP_ADMIN_PASSWORD`) e cria uma única conta administradora.

- **Por que está assim:** acesso somente por convite, controlado pela própria ONG, foi um requisito definido com o cliente desde o brief inicial — reduz superfície de ataque e garante que só pessoas autorizadas pela ONG entrem no sistema. O bootstrap de um único admin fixo faz sentido quando existe apenas uma organização para inicializar.

### 1.6 Autorização e permissões

O controle de acesso é granular e modular, definido em `convex/permissions.ts`: existe um catálogo fechado de permissões (`PERMISSION_CATALOG`, ex.: `dogs.edit`, `occurrences.create_legal`, `users.manage_permissions`), agrupadas em módulos de UI (`UI_MODULES`: dogs, people, occurrences, adoptions, team, settings, system) e em quatro níveis por módulo (none/read/write/manage). Um usuário carrega um array de `permissions` diretamente no seu próprio documento em `users`; templates de permissão (`permission_templates`) só existem para facilitar a atribuição em lote, sem afetar a checagem em si. A validação acontece sempre no backend: funções como `requirePermission` e `requireAnyPermission` (`convex/lib/auth.ts`) são chamadas no início de cada query/mutation sensível, lançando um erro `forbidden` quando a permissão não está presente — a interface pode esconder botões, mas quem garante a regra é sempre o Convex.

- **Por que está assim:** o princípio "toda regra de permissão deve ser validada no backend" (`docs/sistema/architecture.md`) existe porque controles só na interface são triviais de contornar. O modelo é hoje inteiramente global: uma permissão vale para o sistema inteiro, porque o sistema inteiro pertence a uma única ONG — não existe (nem precisa existir, hoje) o conceito de "permissão dentro da organização X".

### 1.7 Frontend e rotas

O roteamento (`src/app/routes.tsx`, react-router-dom) define uma árvore única e fixa de rotas: um layout de autenticação (login, redefinição de senha, aceitar convite) e um layout autenticado (dashboard, animais, pessoas, adoções, devoluções, equipe, configurações, auditoria, notificações, perfil). Não existe nenhum segmento de organização na URL, nem tela de "escolher ONG" após o login, porque só existe uma ONG possível.

- **Por que está assim:** com uma única organização, qualquer seleção de contexto seria redundante — o usuário autenticado já está, por definição, dentro da única organização que existe.

### 1.8 Síntese: por que a arquitetura é single-tenant hoje

Reunindo os pontos acima, a arquitetura atual do OOPA é single-tenant por decisão consciente e documentada, sustentada por três motivos concretos:

- **1. Escopo fechado com o cliente real:** a ONG OPAA é a única organização usuária do sistema nesta fase do projeto; o requisito de suportar múltiplas ONGs nunca existiu no brief nem nos ajustes formais recebidos.
- **2. Simplicidade proporcional ao problema (YAGNI):** adicionar isolamento entre organizações — coluna extra em toda tabela, índice composto em toda consulta, validação de escopo em toda função — é complexidade real que só se paga quando o requisito existe de fato.
- **3. Contexto acadêmico com prazo definido (RP4):** o projeto está sendo entregue em fases (0 a 11 concluídas, 12 em diante em andamento) com escopo negociado explicitamente para caber no tempo disponível; multi-tenant e conformidade formal com a LGPD foram os dois itens explicitamente classificados como Won't have na priorização de requisitos atual.

---

## Parte 2 — Proposta de evolução para multi-tenant

Esta seção propõe o que seria necessário mudar para o OOPA passar a atender mais de uma ONG (e mais de uma cidade) na mesma instalação do sistema, mantendo os dados de cada organização isolados entre si. É uma proposta de arquitetura — nada aqui foi implementado nem altera o código ou a documentação atual do repositório; `docs/sistema/architecture.md` continua refletindo o estado hoje.

### 2.1 O que "multi-tenant" significa neste contexto

Multi-tenant, aqui, significa: várias ONGs (cada uma com sua própria cidade, bairros, equipe, animais, pessoas e ocorrências) usando a mesma aplicação e o mesmo banco de dados, sem que uma organização consiga ver, buscar ou modificar dados de outra. Isso reverte diretamente a decisão registrada em `docs/sistema/architecture.md` ("não desenhar multi-tenant até existir requisito real") e o requisito RNF06 da priorização atual (hoje Won't have) — ou seja, é uma mudança de escopo do produto, não apenas um ajuste técnico pontual.

### 2.2 Antes de tudo: continuar com o Convex, ou trocar de stack?

Essa é a pergunta certa a se fazer antes de desenhar qualquer coisa, e a resposta não deveria ser "o que dá menos trabalho" — deveria ser "o que é melhor para o projeto", considerando o que já existe, o que está em jogo (um sistema real, em uso pela OPAA) e o prazo do RP4. Esta seção compara as duas alternativas de forma honesta antes de recomendar um caminho.

#### 2.2.1 A alternativa: banco relacional com RLS nativa (Postgres/Supabase)

A principal razão para se cogitar sair do Convex é técnica e real: o Convex não tem um equivalente nativo ao Row-Level Security (RLS) do PostgreSQL — um mecanismo em que o próprio banco de dados aplica a política de isolamento em toda consulta, mesmo que o código da aplicação tenha um bug ou esqueça um filtro. O Postgres tem RLS há mais de dez anos, testado em produção por um número muito grande de produtos SaaS multi-tenant; o Supabase (Postgres gerenciado com auth, storage e realtime prontos, o concorrente mais próximo do Convex nesse quesito) expõe RLS como a forma recomendada de isolar tenants. Isso é uma camada de segurança a mais — defesa em profundidade no próprio banco, não só na aplicação.

#### 2.2.2 O Convex tem um padrão nativo para isso, e não é RLS manual

A pesquisa para este documento mostrou algo que muda a análise em relação à primeira versão: o Convex tem, sim, uma resposta oficial e madura para multi-tenant, e ela não depende de "lembrar de chamar uma função de checagem" em cada query. O pacote oficial `convex-helpers` expõe dois mecanismos que se complementam:

- **customQuery / customMutation —** criam uma versão personalizada de query/mutation que já injeta, antes de qualquer código de negócio rodar, a organização do usuário autenticado no contexto (`ctx.org`) e valida a permissão de acesso a ela. A documentação oficial do Convex (stack.convex.dev/authorization) descreve exatamente esse padrão para aplicações "por time/organização": uma função como `teamMemberMutation` recebe um `teamId`, confirma que o usuário é membro ativo daquele time e só então expõe o contexto autorizado ao handler — o desenvolvedor literalmente não tem como escrever uma mutation "por time" sem passar por essa validação, porque o tipo TypeScript da função exige o contexto autorizado.
- **wrapDatabaseReader / wrapDatabaseWriter (o "RLS do Convex") —** um segundo pacote de `convex-helpers` permite definir regras de leitura/escrita/inserção por tabela uma única vez e envolver o `db` nessas regras; toda vez que o código chama `db.get()`, `db.query()`, `db.patch()` ou `db.insert()` através desse wrapper, a regra é checada automaticamente, sem exigir uma chamada explícita em cada função. Isso é, na prática, um RLS de aplicação: mais próximo do banco do que uma checagem solta em cada handler, ainda que não seja o mesmo mecanismo do Postgres.

Existe até um pacote de terceiros dedicado inteiramente a isso (`convex-tenants`), e exemplos de produtos reais construídos sobre Convex com múltiplas organizações/workspaces e cobrança por tenant — ou seja, esse não é um caminho improvisado, é um padrão usado em produção por outros projetos.

#### 2.2.3 Comparando as duas opções de forma direta

| Critério | Ficar no Convex (customFunctions + RLS de aplicação) | Migrar para Postgres/Supabase (RLS nativa) |
|---|---|---|
| Onde o isolamento é garantido | No código da aplicação: funções customizadas (customQuery/customMutation) + wrapDatabaseReader/Writer, reforçadas por tipos TypeScript. | No próprio banco (RLS): a política vale mesmo que a aplicação tenha um bug ou esqueça um filtro. |
| Maturidade do padrão para este caso | Documentado oficialmente pelo Convex para apps "por time/organização"; existe pacote de terceiros dedicado (convex-tenants). Ainda exige disciplina para sempre usar o builder correto em vez do cliente de banco cru. | Row-level security é recurso nativo do PostgreSQL há mais de uma década, testado em larga escala por produtos SaaS multi-tenant. |
| Custo de adotar a partir de agora | Incremental: muda como queries/mutations são escritas; banco, auth, storage e tempo real continuam os mesmos. | Reescrita completa do backend: schema em SQL, novo provedor de autenticação, novo armazenamento de arquivos, perda do tempo real "de graça" do Convex, suíte de testes refeita do zero. |
| Risco para o cronograma (RP4) e para a ONG OPAA | Baixo: o sistema já em uso continua funcionando durante toda a migração incremental (seção 2.6). | Alto: o sistema para de evoluir (ou roda duas versões em paralelo) até a reescrita terminar — meses de trabalho sem entregar valor novo à ONG. |
| Onde brilha | Quando já existe um sistema funcionando e testado sobre Convex, como é o caso do OOPA hoje. | Quando o projeto está começando do zero e a defesa em profundidade no próprio banco pesa mais que a velocidade de entrega. |

*Comparação entre manter o Convex com os mecanismos de isolamento descritos em 2.2.2 e migrar para um banco relacional com RLS nativa.*

#### 2.2.4 Recomendação

A recomendação deste documento é permanecer no Convex, adotando o padrão customQuery/customMutation + wrapDatabaseReader/Writer descrito em 2.2.2 como o mecanismo de isolamento — e não porque seja o caminho mais fácil, mas porque, olhando os quatro critérios da tabela acima em conjunto, ele é o que melhor serve ao projeto real que existe hoje:

- **1. O sistema já existe e já está em uso:** 11 fases foram entregues e testadas sobre Convex, com um cliente real (a OPAA) recebendo valor agora. Uma migração de stack jogaria fora esse trabalho testado e pausaria a evolução do sistema por um tempo longo — um custo concreto, não hipotético.
- **2. A lacuna de segurança que motivaria a troca tem uma resposta oficial dentro do próprio Convex:** o receio de "esquecer um filtro em uma query" — o principal argumento a favor do RLS nativo do Postgres — é endereçado pelo padrão de customFunctions: o TypeScript literalmente não compila um handler "por organização" que não passe pelo contexto autorizado, o que é uma garantia estrutural bem mais forte do que uma convenção que depende de disciplina da equipe.
- **3. RLS nativa é uma vantagem real do Postgres, mas não é gratuita:** ela normalmente exige aprender e manter políticas SQL (`CREATE POLICY`) por tabela, o que também é código que pode ter bugs — troca uma disciplina (lembrar de escopar no TypeScript) por outra (escrever e testar política SQL corretamente), sem eliminar a necessidade de testes de isolamento em nenhum dos dois casos.
- **4. Isso não fecha a porta definitivamente:** se o sistema crescer muito além do escopo atual (muitas ONGs, exigências de compliance mais rígidas, uma equipe maior), reavaliar Postgres/Supabase nesse momento futuro é razoável — mas decidir isso hoje, para o RP4 e para o estágio atual da parceria com a OPAA, adicionaria risco de cronograma sem um ganho de segurança que já não seja alcançável dentro do Convex.

O restante desta Parte 2 já assume essa recomendação: as mudanças de arquitetura descritas a seguir usam o padrão de customFunctions do Convex como o guard central de organização, no lugar de uma função de checagem manual solta em cada query.

### 2.3 Mudanças na arquitetura (foco principal)

#### 2.3.1 Nova entidade organizations

Uma nova tabela `organizations` passa a ser a raiz de todo o resto do sistema: nome da ONG, cidade, um identificador amigável (slug, útil se o roteamento for por subdomínio), dados de contato institucional e um campo ativo. Toda ONG que hoje é "a" organização implícita do sistema passa a ser um registro nesta tabela.

#### 2.3.2 organization_id em cada tabela de domínio

A mudança de schema mais ampla é adicionar `organization_id` (referência a `organizations`) em quase toda tabela hoje definida em `convex/schema.ts`, e reescrever os índices existentes para começar por esse campo — sem isso, uma consulta continuaria varrendo registros de todas as ONGs e filtrando depois, o que é lento e arriscado (basta esquecer o filtro uma vez para vazar dados entre organizações).

| Tabela | Situação hoje | O que muda |
|---|---|---|
| organizations (nova) | Não existe | Tabela raiz do tenant: nome, cidade, slug, ativo. Toda outra tabela passa a referenciá-la. |
| users | Índice único global "email" | Ganha organization_id. Índice "email" único global precisa virar composto (organization_id, email) ou uma tabela de vínculo separada, se um mesmo e-mail puder atuar em mais de uma ONG. |
| user_invites | Sem escopo | Ganha organization_id; o convite passa a existir dentro de uma organização específica. |
| permission_templates | 5 templates globais (seed único) | Ganha organization_id; cada ONG define e customiza os próprios perfis de permissão. |
| dogs | Índice "by_microchip" global | Ganha organization_id; índices de busca (microchip, status) passam a ser compostos (organization_id, campo). |
| people | Índices "by_cpf" e "by_rg" globais | Ganha organization_id; mesmo CPF poderia, em tese, existir em ONGs diferentes (pessoa cadastrada em duas cidades). |
| bairros | Lista global única | Ganha organization_id; bairros são específicos da cidade de cada ONG. |
| occurrence_types | Catálogo global único | Ganha organization_id; cada ONG pode ter categorias e gravidades próprias. |
| occurrences | Índices by_dog/by_pessoa/by_type/by_gravity/by_bairro/by_date, todos globais | Ganha organization_id; todo índice de listagem precisa incluí-lo como primeiro campo para não escanear a base inteira. |
| notifications | Escopada só por user_id | Indiretamente segura hoje (usuário já pertence a 1 ONG), mas precisa de auditoria extra se existir usuário cross-tenant (suporte). |
| audit_logs | Índice único global "by_created_at" | Ganha organization_id; log de auditoria de uma ONG nunca pode ficar visível para outra. |
| ocr_logs | Índice único global "by_created_at" | Ganha organization_id, por consistência, ainda que seja um log técnico de baixo risco. |

*Impacto da mudança para multi-tenant, tabela a tabela (convex/schema.ts).*

#### 2.3.3 Autenticação e vínculo usuário–organização

Hoje um usuário simplesmente existe; em um sistema multi-tenant ele precisa pertencer a uma organização (ou, se for permitido colaborar com mais de uma ONG, existir uma tabela de vínculo separada usuário–organização, em vez de um campo único). O fluxo de convite (`user_invites`) e o de criação de conta (`createOrUpdateUser`, em `convex/auth.ts`) precisam passar a resolver a organização do convite antes de ativar a conta — hoje esse fluxo não tem noção de organização nenhuma. O bootstrap do primeiro administrador (`convex/bootstrap.ts`), que hoje cria um único admin fixo, precisa virar um fluxo de "provisionar organização + primeiro administrador dela", repetível para cada nova ONG.

#### 2.3.4 Autorização: escopo de organização como parte do contrato de cada função

O sistema de permissões (`convex/permissions.ts`) continua necessário exatamente como está — módulos, níveis, templates — mas passa a responder apenas "o que o usuário pode fazer", nunca "onde ele pode fazer". Seguindo a recomendação de 2.2.4, o "onde" passa a ser resolvido por uma camada de customQuery/customMutation (construída com `convex-helpers`): toda query e mutation de domínio deixa de ser escrita com query/mutation puros do Convex e passa a usar um builder `orgQuery`/`orgMutation`, que já resolve e injeta a organização do usuário autenticado no contexto antes do handler rodar, ao lado de `wrapDatabaseReader`/`Writer` para que leituras e escritas por `_id` sejam automaticamente filtradas pela organização certa.

- **Diferença em relação a um guard manual:** hoje `getCurrentUser` e `requirePermission` (`convex/lib/auth.ts`) não verificam organização nenhuma porque não existe outra para verificar. A proposta não é adicionar uma chamada `requireSameOrganization()` que alguém pode esquecer de fazer — é trocar a própria assinatura das funções de domínio, de forma que escrever uma query "fora" do contexto de organização deixe de compilar. Isso reduz o principal risco de um sistema multi-tenant (esquecer o filtro em uma função nova) de "depende de disciplina da equipe" para "depende do compilador".

#### 2.3.5 Índices e consultas de listagem

Toda consulta de listagem hoje escrita como `ctx.db.query("dogs").withIndex("by_status", ...)` precisa passar a filtrar primeiro por organização: `withIndex("by_organization_and_status", (q) => q.eq("organization_id", org._id).eq("status_atual", status))`. Isso vale para toda consulta em `dogs.ts`, `people.ts`, `occurrences.ts`, `notifications.ts`, `audit.ts` e demais arquivos de domínio em `convex/` — é uma mudança pequena por arquivo, mas espalhada por praticamente todo o backend.

#### 2.3.6 Armazenamento de arquivos

Fotos de animais e de ocorrências (`dog_photos`, `occurrence_photos`) já são indiretamente escopadas hoje, porque cada foto referencia um `dog_id` ou `occurrence_id` que passaria a pertencer a uma organização. O ponto de atenção é a emissão de URLs assinadas de leitura/upload (`convex/lib/storage.ts` e a integração futura com Cloudflare R2, prevista em `docs/sistema/architecture.md`): a função que gera essas URLs precisa validar a organização do recurso antes de assinar, para que um link não vaze acesso a um arquivo de outra ONG.

#### 2.3.7 Auditoria

`audit_logs` precisa ganhar `organization_id` e o índice `by_created_at` precisa virar composto (organization_id, created_at) — hoje a trilha de auditoria é uma lista única e global; em um sistema multi-tenant, a auditoria de uma ONG jamais pode ser visível para outra, nem mesmo agregada.

#### 2.3.8 Frontend e roteamento

As rotas atuais (`src/app/routes.tsx`) não têm nenhum segmento de organização. Existem três caminhos possíveis, com complexidade e custo diferentes:

- **Subdomínio por ONG (ex.: opaa.oopa.app):** mais claro para o usuário e mais fácil de isolar sessão por organização, mas exige configuração de DNS/certificado por tenant.
- **Prefixo de rota (ex.: /org/opaa/dogs):** mais simples de implementar sobre a estrutura de rotas atual, sem depender de infraestrutura de DNS.
- **Seleção implícita pós-login:** se cada usuário pertencer a uma única organização (o caso mais simples), a própria sessão já resolve a organização, sem precisar de nada na URL — só é insuficiente se algum usuário precisar alternar entre ONGs.

A recomendação, para manter a complexidade proporcional ao que foi decidido em 2.3.3, é começar pela seleção implícita (um usuário pertence a uma organização) e só evoluir para prefixo de rota ou subdomínio se surgir a necessidade real de um usuário atuar em mais de uma ONG — o mesmo princípio de simplicidade que já orienta o projeto hoje.

#### 2.3.9 Testes

A suíte atual (`dogs.test.ts`, `people.test.ts`, `occurrences.test.ts`, `permissions.test.ts`, entre outros) testa regras de negócio e permissões, mas não tem nenhum conceito de organização para testar. O caso de teste mais importante a introduzir é o de isolamento: criar duas organizações de teste e garantir, para cada query e mutation sensível, que um usuário da organização A nunca consegue ler, listar ou alterar um registro da organização B — esse conjunto de testes passa a ser tão crítico quanto os testes de permissão existentes, mesmo com o reforço do compilador descrito em 2.3.4.

### 2.4 Mudanças gerais, além da arquitetura

Fora do núcleo técnico descrito acima, virar multi-tenant também implica mudanças de produto e processo — descritas aqui de forma mais breve, já que o pedido é focar principalmente na arquitetura:

- **Onboarding de novas ONGs:** hoje não existe nenhum fluxo de "cadastrar uma nova organização" — seria preciso decidir se isso é feito manualmente (equipe técnica cria a ONG) ou por um fluxo de autoatendimento com aprovação.
- **Configurações que hoje são globais viram configuráveis por ONG:** bairros, tipos de ocorrência e templates de permissão são catálogos únicos hoje; cada ONG passaria a definir os seus próprios, o que também é trabalho de interface (telas de configuração já existentes precisam aceitar que os dados variam por organização).
- **Papel de suporte cross-tenant:** para dar suporte técnico a várias ONGs ao mesmo tempo, alguém da equipe do sistema (não da ONG) provavelmente precisa enxergar mais de uma organização — isso exige um papel especial, auditado separadamente, e não deve ser confundido com o Administrador ONG de hoje.
- **LGPD formal:** hoje é Won't have (RNF07 na priorização atual) porque existe apenas um controlador de dados (a OPAA). Com múltiplas ONGs na mesma base, cada uma é controladora dos seus próprios dados perante a LGPD, e isso tende a tornar a conformidade formal um requisito real, não mais opcional.
- **Identidade visual e branding por tenant:** se o sistema passar a atender ONGs além da OPAA como produto, pode fazer sentido permitir nome/logo próprios por organização — hoje a identidade visual ("Caramelo", DESIGN.md) é única e fixa.
- **Modelo de custo/plano:** caso o sistema deixe de ser um projeto para uma única ONG parceira e passe a atender várias como produto, surge a necessidade de decidir como cada organização é cobrada ou patrocinada — está fora do escopo técnico, mas é uma decisão de produto que a arquitetura escolhida em 2.2 e 2.3 não resolve sozinha.

### 2.5 Estratégia de migração incremental

A migração não precisa (nem deve) ser feita de uma vez. Uma ordem segura, que mantém o sistema funcionando para a OPAA durante toda a transição, é:

| Etapa | Descrição |
|---|---|
| 1 | Criar a tabela organizations e um registro para a ONG OPAA (tenant "default"). |
| 2 | Adicionar organization_id opcional em todas as tabelas de domínio; preencher (backfill) todos os registros existentes apontando para o tenant "default". |
| 3 | Criar os novos índices compostos (organization_id + campo) ao lado dos antigos, sem removê-los ainda. |
| 4 | Adaptar getCurrentUser/requirePermission (convex/lib/auth.ts) para carregar e expor a organização do usuário autenticado. |
| 5 | Criar um guard central de organização (ex.: requireSameOrganization) e aplicá-lo em toda query/mutation que lê ou grava um documento por _id. |
| 6 | Reescrever as queries de listagem para usar os índices compostos e, só então, tornar organization_id obrigatório no schema. |
| 7 | Adaptar convites (user_invites) e bootstrap.ts para provisionar organização + primeiro administrador. |
| 8 | Adaptar o frontend e as rotas para refletir a organização atual (subdomínio, prefixo de rota ou seleção implícita). |
| 9 | Reescrever a suíte de testes (dogs.test.ts, people.test.ts, occurrences.test.ts etc.) cobrindo isolamento entre organizações como caso crítico. |
| 10 | Remover os índices globais antigos só depois de confirmar que nenhuma query ainda depende deles. |

### 2.6 Riscos e trade-offs

- **Vazamento de dados entre organizações:** continua sendo o risco central de qualquer sistema multi-tenant. O padrão de customFunctions descrito em 2.2.2/2.3.4 reduz drasticamente esse risco (o compilador impede usar uma query fora do contexto autorizado), mas não o elimina sozinho — os testes de isolamento (2.3.9) continuam sendo não-negociáveis, no mesmo nível dos testes de permissão hoje.
- **Aumento de complexidade permanente:** toda função nova, dali em diante, precisa ser escrita usando o builder orgQuery/orgMutation em vez do query/mutation puro do Convex — uma convenção nova para a equipe aprender, ainda que reforçada pelo compilador.
- **Custo de reescrever índices e queries existentes:** praticamente todo arquivo de domínio em `convex/` (dogs.ts, people.ts, occurrences.ts, notifications.ts, audit.ts, permissionTemplates.ts, bairros.ts, occurrenceTypes.ts) precisa de revisão, mesmo sem mudar a regra de negócio em si.
- **Decisão de produto antes da decisão técnica:** a estratégia de roteamento (2.3.8), o modelo de vínculo usuário–organização (um-para-um ou um-para-muitos) e o fluxo de onboarding (2.4) precisam ser decididos com a ONG/orientador antes da implementação — são decisões que mudam o desenho técnico, não só a interface.

Em resumo: tecnicamente viável dentro da arquitetura atual do Convex, sem precisar migrar de stack — mas ainda assim uma mudança que atravessa o sistema inteiro, não um módulo isolado, porque o isolamento entre organizações precisa valer em cada tabela, em cada índice e em cada query, sem exceção.

### 2.7 Resumo comparativo: como está hoje x como fica com multi-tenant

Depois de todo o detalhamento acima, vale reunir num só lugar o que de fato muda. Em uma frase: a arquitetura em si não é substituída — o Convex continua sendo a única camada de backend, o frontend continua sendo a mesma SPA React, o sistema de permissões continua com a mesma estrutura de módulos e níveis, e as ferramentas de teste são as mesmas. O que muda é que o schema, os índices, a autorização e alguns fluxos específicos (convite, bootstrap, emissão de URL assinada, auditoria) passam a carregar e respeitar uma organização — é uma mudança horizontal, que atravessa quase todo arquivo do backend em pequenas doses, e não uma reescrita vertical de uma camada inteira.

| Aspecto | Hoje (single-tenant) | Com multi-tenant |
|---|---|---|
| Escopo do produto | Uma ONG, em uma cidade. | Múltiplas ONGs, cada uma com sua própria cidade. |
| Infraestrutura / deployment | Um projeto Convex único. | Continua um único projeto Convex — não vira um deployment por ONG. |
| Frontend, design system e testes | Vite + React + TypeScript, shadcn/ui, Vitest, Playwright. | Sem mudança nenhuma. |
| Schema (convex/schema.ts) | Tabelas atuais, sem nenhum conceito de organização. | Ganha a tabela organizations; quase toda tabela ganha organization_id (ver tabela da seção 2.3.2). |
| Índices de busca | Globais: by_microchip, by_cpf, by_rg, by_created_at etc. | Compostos por organização: (organization_id + campo). |
| Sistema de permissões (convex/permissions.ts) | Módulos e níveis (none/read/write/manage), catálogo fechado. | Sem mudança na estrutura — continua respondendo só "o que" o usuário pode fazer, nunca "onde". |
| Isolamento entre contas | Implícito: só existe uma ONG, então não há o que isolar. | Explícito: camada de customQuery/customMutation + wrapDatabaseReader/Writer (seção 2.3.4). |
| Autenticação (convex/auth.ts) | Só por convite; um único fluxo fixo. | Continua só por convite; o convite passa a pertencer a uma organização específica. |
| Bootstrap do administrador (bootstrap.ts) | Cria um único admin fixo. | Vira "provisionar organização + primeiro admin dela", repetível por ONG. |
| Rotas do frontend | Fixas, sem seleção de organização. | Sessão resolve a organização automaticamente (seleção implícita — seção 2.3.8). |
| Storage de fotos/arquivos | URL assinada emitida sem checagem extra. | Emissão da URL assinada passa a validar a organização do recurso antes de assinar. |
| Auditoria (audit_logs) | Uma lista única e global. | Uma trilha de auditoria por organização, nunca visível entre ONGs. |
| Testes automatizados | Cobrem regras de negócio e permissões. | Ganham um conjunto novo e crítico: testes de isolamento entre organizações. |
| Identidade visual / branding | Única e fixa ("Caramelo", DESIGN.md). | Pode continuar única, ou virar configurável por ONG — decisão de produto, não obrigatória (seção 2.4). |

*Comparação lado a lado entre o estado atual do sistema e o estado proposto com suporte a múltiplas ONGs.*

- **O que fica igual:** a plataforma (Convex), a stack de frontend, o design system, as ferramentas de qualidade (Vitest/Playwright/ESLint), a estrutura do sistema de permissões e o modelo de um único deployment.
- **O que muda:** o schema ganha uma tabela e uma coluna nova em quase toda tabela existente, os índices viram compostos, surge uma camada nova de autorização por organização, e um punhado de fluxos específicos (convite, bootstrap, storage, auditoria, rotas) passam a ser conscientes de qual organização estão servindo.

### 2.8 Fontes consultadas para a recomendação de 2.2

- Convex Developer Hub — Best Practices (docs.convex.dev/understanding/best-practices).
- Convex Stack — "Row Level Security" (stack.convex.dev/row-level-security).
- Convex Stack — "Authorization Best Practices and Implementation Guide" (stack.convex.dev/authorization), com o padrão de customFunctions por time/organização.
- Repositório get-convex/convex-helpers — módulos customFunctions e server/rowLevelSecurity.ts (github.com/get-convex/convex-helpers).
