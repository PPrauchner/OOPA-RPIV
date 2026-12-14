# OOPA-RPIV

Documentação de **RP IV** sobre o **OOPA**, sistema de gestão para ONG de
proteção animal desenvolvido em parceria com a **ONG OPAA**.

O sistema existente foi construído deliberadamente para uma única ONG. O
trabalho da disciplina é evoluí-lo para **multi-tenant**: várias organizações no
mesmo sistema, com isolamento de dados entre elas. Este repositório reúne os
artefatos que descrevem o sistema atual, o modelo de domínio e essa mudança —
e o código sobre o qual ela é implementada.

---

## Como rodar

Requer Node 24 e um deployment Convex próprio — este repositório não aponta para
o deployment do sistema de referência.

```bash
npm install
npm run dev
```

Em outro terminal, para trabalhar no backend:

```bash
npm run dev:convex
```

### Cada pessoa tem o próprio deployment

O Convex não tem "deployment de desenvolvimento compartilhado": o modelo é **um
deployment de dev por pessoa**. A equipe entra no mesmo projeto Convex
(`oopa-rpiv`, time `pietro-mprauchner`) — o que se compartilha é o projeto: um
dashboard, os deployments visíveis entre o time e um lugar comum para o
deployment de produção quando existir. Os **dados são de cada um**, e as
**chaves das integrações são por deployment**.

Na primeira vez:

```bash
npx convex login     # precisa de terminal interativo — pede aceite dos ToS
npm run dev:convex   # pergunta em qual projeto conectar e grava .env.local
```

`npx convex login` **não roda dentro de agente nem em shell não-interativo**.

Se em algum momento várias pessoas precisarem ver **os mesmos dados na mesma
tela** — a apresentação da disciplina, por exemplo —, a saída é copiar o mesmo
`.env.local` para todas, apontando todo mundo para um único deployment. É
exceção pontual, não forma de trabalho: todos escrevem no mesmo banco, e quem
rodar `npm run dev:convex` sobrescreve as funções para todos.

### Os dois lugares de env — e a falha silenciosa

Existem **dois** lugares de variável de ambiente, e eles não se falam:

| Onde | O quê | Quem lê |
|---|---|---|
| `.env.local` (arquivo, ignorado pelo git) | `CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL` | o Vite, no build do frontend |
| Deployment Convex (servidor) | `OCR_SPACE_API_KEY`, `OCR_SPACE_API_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SITE_URL` | o backend, via `process.env` em `convex/` |

> **A armadilha.** Chave de integração colocada no `.env.local` compila, roda e
> falha em runtime **sem nunca ter sido lida**: `process.env.RESEND_API_KEY` em
> `convex/emails.ts` e `process.env.OCR_SPACE_API_KEY` em
> `convex/ocrRecognize.ts` leem o env do **deployment**, não o arquivo. O
> [`.env.example`](.env.example) lista os nomes das duas famílias para
> referência — só as duas primeiras linhas dele vão para o arquivo.

> **Nunca prefixe uma chave com `VITE_`.** O prefixo publica o valor no bundle
> do navegador. `VITE_CONVEX_URL` é pública por natureza; chave de API não é.

Variáveis do deployment se setam por linha de comando ou pelo dashboard do
Convex — é o mesmo lugar:

```bash
npx convex env set RESEND_API_KEY re_...
npx convex env set RESEND_FROM_EMAIL "OOPA <onboarding@resend.dev>"
npx convex env set SITE_URL http://localhost:5173
npx convex env set OCR_SPACE_API_KEY sua-chave
npx convex env list
```

`OCR_SPACE_API_URL` fica **vazio** no plano gratuito — sem ele o código usa
`https://api.ocr.space/parse/image`. Só planos PRO recebem endpoint próprio.

**De onde saem as chaves:**

- **OCR.space** — chave gratuita em `https://ocr.space/ocrapi/freekey`, com cota
  por IP/dia e limite de 1 MB por arquivo (o frontend já reduz a foto antes de
  enviar).
- **Resend** — conta gratuita em `https://resend.com`. Sem domínio verificado, o
  remetente `onboarding@resend.dev` só entrega para o e-mail do titular da
  conta; para os outros, o envio é aceito e não chega.

**Nada do multi-tenant depende dessas chaves.** Sem elas o sistema roda: o que
não funciona é convite/reset de senha (`convex/emails.ts`) e a leitura do
microchip pela câmera (`convex/ocrRecognize.ts`) — ambos falham com uma
mensagem de "não configurado", e o microchip continua podendo ser digitado à
mão.

**Não ligue `OCR_PROVIDER=fixture` no seu deployment.** Esse seam existe para os
testes automatizados, que setam `OCR_PROVIDER` e `OCR_FIXTURE_TEXT` no próprio
processo. Ligado no deployment para poupar cota, ele faz a `OCR_SPACE_API_KEY`
nunca ser lida e qualquer foto devolver o mesmo número — se ligar, desligue
depois com `npx convex env remove OCR_PROVIDER`.

**As specs autenticadas do Playwright** semeiam e entram no deployment do
`.env.local`, então ele precisa:

- das funções atuais (`npx convex dev` rodando ou rodado);
- das variáveis do Convex Auth: `JWT_PRIVATE_KEY`, `JWKS` e `SITE_URL`;
- de `E2E_SEED_ENABLED=true` (`npx convex env set E2E_SEED_ENABLED true`). É a
  trava do `e2eSeed:reset`, que apaga as ONGs `e2e-*` e recria a conta de
  teste — **nunca ligue em produção**.

**Para testar à mão com duas ONGs**, rode o seed de desenvolvimento no seu
deployment:

```bash
npx convex run devSeeds:seed '{"password": "uma-senha-sua"}'
```

Ele cria as ONGs `opaa-alegrete` e `patas-pelotas`, cada uma com equipe, cães,
pessoas, ocorrências e catálogos próprios (bairros, tipos de ocorrência e
modelos de permissão), e a conta `parceiro@dev.local`, com vínculo nas duas e
permissões diferentes em cada. A equipe é `admin@opaa.dev.local`,
`voluntario@opaa.dev.local`, `admin@patas.dev.local` e
`voluntario@patas.dev.local`; todas as contas recebem a senha passada (sem ela,
vale `BOOTSTRAP_ADMIN_PASSWORD` do deployment). Os nomes não se repetem entre as
ONGs: qualquer nome da outra ONG na tela é vazamento. Rodar de novo só completa
o que falta — não duplica nem apaga nada.

Isto aqui é **desenvolvimento local**. Publicação em produção tem checklist
próprio: [`docs/sistema/deploy-checklist.md`](docs/sistema/deploy-checklist.md).

### Portão de qualidade

Antes de considerar qualquer tarefa concluída:

```bash
npm run quality
```

Roda lint, typecheck, testes com cobertura e build. Os comandos granulares
existem também: `npm run lint`, `npm run typecheck`, `npm run test`,
`npm run test:e2e`, `npm run build`.

### Convex

Antes de alterar schema, queries, mutations, actions ou auth, leia
`convex/_generated/ai/guidelines.md`. Esse diretório é gerado — não edite à mão.
Para atualizar os AI files: `npm run convex:ai-files`.

---

## Índice da documentação

### Requisitos e casos de uso

| Documento | Conteúdo |
|---|---|
| [Requisitos e priorização](docs/requisitos-priorizacao.md) | Requisitos funcionais e não funcionais, com priorização **MoSCoW** definida junto ao cliente e o status real de implementação, conferido no código-fonte |
| [Casos de uso](docs/documentacao-casos-de-uso.md) | Atores e casos de uso UC01–UC10, acompanhando o diagrama elaborado no Astah |

### Diagramas UML

| Documento | Diagramas |
|---|---|
| [Casos de uso](docs/documentacao-casos-de-uso.md) | Diagrama de casos de uso do sistema |
| [Diagrama de classes](docs/documentacao-diagrama-de-classes.md) | Visão unificada de pessoas, animais, ocorrências, resgates, castrações, adoções, atendimentos veterinários e administração |
| [Diagramas de sequência](docs/diagrama-sequencia.md) | Sete fluxos, de UC01 a UC07 |
| [Componentes e pacotes](docs/documentacao-diagramas-de-componentes-e-pacotes.md) | Diagrama de componentes e diagrama de pacotes, com a legenda de estereótipos |

### Arquitetura e decisões

| Documento | Conteúdo |
|---|---|
| [Arquitetura e evolução para multi-tenant](docs/arquitetura-multi-tenant.md) | Parte 1: a arquitetura atual e por que ela é assim. Parte 2: o que muda para suportar múltiplas ONGs |
| [ADR 0001 — Isolamento entre ONGs no Convex](docs/adr/0001-isolamento-multi-tenant-no-convex.md) | A decisão de isolar os dados em duas camadas, com as alternativas consideradas e as consequências |

### Documentação do sistema

Herdada do repositório de referência, descreve o sistema como ele já existe.
Vive em `docs/sistema/` para não se misturar aos artefatos de RP IV.

| Documento | Conteúdo |
|---|---|
| [Arquitetura](docs/sistema/architecture.md) | Arquitetura do sistema implementado, incluindo a decisão original de não desenhar multi-tenant |
| [Product brief](docs/sistema/product-brief.md) | O produto, seus usuários e o escopo original |
| [Qualidade](docs/sistema/quality.md) | Estratégia de testes e o portão de qualidade |
| [Backlog de implementação](docs/sistema/implementation-backlog.md) · [v2](docs/sistema/implementation-backlog-v2.md) | O backlog que guiou a construção do sistema |
| [Ajustes de módulos com o cliente](docs/sistema/ajustes-cliente-modulos.md) | Ajustes acordados com a ONG |
| [Checklist de deploy](docs/sistema/deploy-checklist.md) | Passos de publicação |

### Logs de sessão

Registros datados de como cada decisão foi tomada. São históricos: descrevem o
que era verdade na data, e não são atualizados depois.

| Log | Conteúdo |
|---|---|
| [01/09/2026 — Grill sobre o multi-tenant](docs/logs/2026-09-01-grill-multi-tenant.md) | Contradições levantadas entre os artefatos e as decisões D01–D12 que as resolveram |
| [02/09/2026 — Corte do PRD em issues](docs/logs/2026-09-02-corte-do-prd-em-issues.md) | Como o PRD virou 52 issues e o mapa de dependências entre elas |

O backlog de implementação vive nas
[issues deste repositório](https://github.com/PPrauchner/OOPA-RPIV/issues).

---

## Estrutura do repositório

```text
convex/              Schema, queries, mutations, actions, crons e tipos gerados
convex/_generated/   Gerado — nunca editar à mão
src/app/             Composição global: providers, rotas, layouts, páginas
src/components/      Componentes reutilizáveis
src/components/ui/   shadcn/ui, adicionados via CLI
src/lib/             Utilitários puros
e2e/                 Fluxos Playwright
docs/                Documentação de RP IV
docs/adr/            Architecture Decision Records
docs/logs/           Logs datados das sessões de decisão
docs/sistema/        Documentação herdada do sistema de referência
assets/              Imagens e PDFs dos diagramas
```

Convenções: documentação em português, nomes de arquivo em kebab-case sem
acentos. Imagens ficam em `assets/` e são referenciadas por caminho relativo —
nada de hospedagem externa, para que os diagramas apareçam em qualquer clone.

---

## Estado atual

O código do sistema já vive aqui, apontando para um deployment Convex próprio de
base vazia — o resultado não volta para o sistema de referência. A etapa em
andamento é implementar o multi-tenant sobre esse código.
