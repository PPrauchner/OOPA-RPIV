# ADR 0005 — Mapeamento objeto-relacional por Data Mapper escrito à mão, sem ORM

**Data:** 22/11/2026
**Status:** aceita
**Contexto da decisão:** grill `ddd-cadeia-e-orm` (P10)

---

## Contexto

Com entidades, objetos de valor e agregados (ADR 0004), alguém precisa traduzir
entre o modelo de objetos e o que o banco guarda. O caminho óbvio seria uma
biblioteca de ORM. Mas o banco é o Convex, que é **de documentos**, tem API
própria (`ctx.db`) e carrega o isolamento entre ONGs (ADR 0001). As restrições
do projeto proíbem introduzir outro ORM ou banco.

## Decisão

**O mapeamento é um *Data Mapper* (Fowler, PoEAA) escrito à mão.** Cada entidade
sabe se converter de e para o seu documento (`fromDocument`/`toDocument`), e o
repository de cada agregado é o único lugar que traduz entre o agregado inteiro e
os documentos das tabelas que ele ocupa. O schema não muda.

Correspondência com o vocabulário relacional:

| Conceito de ORM | No OOPA |
|---|---|
| Tabela ↔ classe | uma entidade por tabela |
| Chave estrangeira | `v.id(...)`: referência entre agregados, sempre por ID |
| *Embedded Value* | objeto de valor achatado em colunas (`Address` → `endereco_*`) |
| *Serialized LOB* | lista embutida no documento (`servicos[]`, `insumos[]` → `AppointmentItem`) |
| *Identity Field* | `_id` do Convex |
| Entidade dependente em outra tabela | entidade interna do agregado gravada pelo repository da raiz (perfil da ONG, histórico de guarda, fotos da ocorrência, prontuário) |

`fromDocument` confia no banco e não revalida formato (regra 4 do PRD #147);
`toDocument` devolve só os campos da tabela, sem os campos de controle, que são
acrescentados pelo repository.

## Opções consideradas

- **Biblioteca de ORM ou ODM.** Recusada: não há ORM que fale com o Convex sem
  contornar o `ctx.db` escopado por ONG, e o projeto proíbe outro banco.
- **Sem mapeamento, usando `Doc<"tabela">` direto como modelo.** Era o estado
  anterior. Recusada porque mantém a obsessão por primitivos que motivou o #130.
