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

Na primeira vez, `npm run dev:convex` pergunta em qual projeto Convex conectar e
grava a configuração em `.env.local`, que não é versionado. As variáveis
esperadas estão em [`.env.example`](.env.example); os segredos das integrações
externas (Resend, OCR.space) são configurados no dashboard do Convex.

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
