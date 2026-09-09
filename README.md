# OOPA-RPIV

Documentação de **RP IV** sobre o **OOPA**, sistema de gestão para ONG de
proteção animal desenvolvido em parceria com a **ONG OPAA**.

O sistema existente foi construído deliberadamente para uma única ONG. O
trabalho da disciplina é evoluí-lo para **multi-tenant**: várias organizações no
mesmo sistema, com isolamento de dados entre elas. Este repositório reúne os
artefatos que descrevem o sistema atual, o modelo de domínio e essa mudança.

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
| [Diagramas de classes](docs/documentacao-diagrama-de-classes.md) | Cinco visões do mesmo domínio: núcleo, denúncias e resgates, castrações, usuários e segurança, configuração e catálogos |
| [Diagramas de sequência](docs/diagrama-sequencia.md) | Sete fluxos, de UC01 a UC07 |
| [Componentes e pacotes](docs/documentacao-diagramas-de-componentes-e-pacotes.md) | Diagrama de componentes e diagrama de pacotes, com a legenda de estereótipos |

### Arquitetura e decisões

| Documento | Conteúdo |
|---|---|
| [Arquitetura e evolução para multi-tenant](docs/arquitetura-multi-tenant.md) | Parte 1: a arquitetura atual e por que ela é assim. Parte 2: o que muda para suportar múltiplas ONGs |
| [ADR 0001 — Isolamento entre ONGs no Convex](docs/adr/0001-isolamento-multi-tenant-no-convex.md) | A decisão de isolar os dados em duas camadas, com as alternativas consideradas e as consequências |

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
docs/         Documentação de RP IV
docs/adr/     Architecture Decision Records
docs/logs/    Logs datados das sessões de decisão
assets/       Imagens e PDFs dos diagramas
```

Convenções: documentação em português, nomes de arquivo em kebab-case sem
acentos. Imagens ficam em `assets/` e são referenciadas por caminho relativo —
nada de hospedagem externa, para que os diagramas apareçam em qualquer clone.

---

## Estado atual

Hoje este repositório contém **apenas a documentação**. A etapa seguinte do
trabalho é trazer o código do sistema para cá e implementar o multi-tenant
sobre ele.
