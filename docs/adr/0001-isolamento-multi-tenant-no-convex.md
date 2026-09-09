# ADR 0001 — Isolamento entre ONGs no Convex, em duas camadas

**Data:** 01/09/2026
**Status:** aceita
**Contexto da decisão:** sessão de *grill* de 01/09/2026 —
[`docs/logs/2026-09-01-grill-multi-tenant.md`](../logs/2026-09-01-grill-multi-tenant.md), D10

---

## Contexto

O OOPA foi construído deliberadamente single-tenant: `docs/sistema/architecture.md`
registra *"uma ONG e uma cidade; não desenhar multi-tenant até existir requisito
real"*. O requisito passou a existir, e o trabalho de RP IV é implementá-lo.

Isso muda a natureza da autorização no sistema. Hoje "validar permissão no
backend" é boa prática: só existe uma ONG, então não há o que isolar, e um filtro
esquecido é no máximo um bug de listagem. Com várias ONGs na mesma base, **o
backend passa a ser a única fronteira de segurança entre organizações** — um
filtro esquecido vira vazamento de dados entre clientes.

O sistema tem 66 arquivos em `convex/` e 110 pontos que resolvem o usuário
autenticado. Toda listagem, toda abertura de ficha por id e toda escrita precisa
respeitar a ONG, sem exceção.

O Convex **não** tem equivalente nativo ao Row-Level Security do PostgreSQL, em
que o próprio banco aplica a política mesmo se a aplicação errar.

## Decisão

**Permanecer no Convex** e implementar o isolamento em **duas camadas**, ambas do
pacote oficial `convex-helpers`:

1. **`orgQuery` / `orgMutation`** (`customQuery`/`customMutation`) — resolvem a
   ONG ativa a partir do vínculo do usuário autenticado e injetam `ctx.org`,
   `ctx.user` e `ctx.membership` **antes** do handler rodar.
2. **`wrapDatabaseReader` / `wrapDatabaseWriter`** — regra de acesso por tabela,
   definida uma única vez e checada a cada `db.get`, `db.query`, `db.patch` e
   `db.insert`.

**Regra de código:** nenhum arquivo de domínio importa `query`/`mutation` puros
do Convex. As exceções são explícitas e poucas: autenticação, portal público
(resolve a ONG pelo slug da rota) e console do administrador da plataforma. Uma
regra de ESLint impede o import direto — é mais barato que confiar em code review.

## Alternativas consideradas

**Migrar para Postgres/Supabase, com RLS nativa.** É a única alternativa que
coloca a política de isolamento dentro do banco, valendo mesmo com bug na
aplicação — defesa em profundidade real, e recurso testado há mais de uma década
em produtos SaaS multi-tenant. Recusada porque o custo é uma reescrita completa do
backend: schema em SQL, outro provedor de autenticação, outro armazenamento de
arquivos, perda do tempo real que hoje vem de graça, e a suíte de testes refeita —
enquanto o sistema, que já está em uso pela OPAA com 11 fases entregues, pararia
de evoluir. E RLS não é gratuita: troca a disciplina de escopar no TypeScript pela
de escrever e testar política SQL corretamente, sem dispensar os testes de
isolamento em nenhum dos dois casos.

**Só os builders `orgQuery`/`orgMutation`.** Menos código de infraestrutura, mas
o acesso por `_id` volta a depender de disciplina — e abrir ficha por id é o
padrão de quase toda tela do sistema.

**Só `wrapDatabaseReader`/`Writer`.** Cobre leitura e escrita sem builder novo,
mas nada obriga uma função nova a resolver a ONG: perde-se exatamente a garantia
do compilador usada como argumento para não migrar para Postgres.

**Um guard manual (`requireSameOrganization()`) chamado em cada função.**
Recusada por ser o modo de falha que se quer eliminar: funciona enquanto ninguém
esquece.

## Consequências

**Positivas**

- Escrever uma função de domínio sem contexto de ONG **não compila**. O principal
  risco de um sistema multi-tenant — esquecer o filtro numa função nova — deixa de
  depender de disciplina da equipe e passa a depender do compilador.
- As duas camadas cobrem vazamentos diferentes: o builder pega "esqueci de filtrar
  na listagem", o wrapper pega "recebi um `_id` de outra ONG e fiz `db.get` nele".
- Nada mais da stack muda: banco, autenticação, armazenamento, tempo real,
  frontend e ferramentas de teste seguem iguais.
- A porta para Postgres continua aberta, se um dia o volume de ONGs ou exigências
  de compliance justificarem.

**Negativas**

- Complexidade permanente: toda função nova, daqui em diante, usa o builder — uma
  convenção a mais para a equipe aprender.
- O isolamento vive na aplicação, não no banco. Um bug nas próprias regras do
  wrapper vaza dados, e nenhuma camada abaixo o pega.
- Os testes de isolamento continuam **não-negociáveis**, no mesmo nível dos testes
  de permissão: cada lane prova, sobre dado da ONG B, as **quatro formas** —
  **não lista, não abre, não altera e não revela**.
  - *Não revela* é a forma mais nova e a mais fácil de esquecer: a resposta para
    dado de outra ONG tem de ser **indistinguível** da resposta para dado que não
    existe. Busca por microchip que devolve "não encontrado" quando o animal está
    em outra ONG; erro de unicidade que denuncia um CPF alheio; contagem de
    resultado que não fecha com a lista — todos vazam sem entregar um único
    registro.
  - O limite dessa forma: ela protege **dado de domínio**, não a existência do
    tenant. O slug de uma ONG é público por desenho (é o link que ela distribui),
    então distinguir "slug inexistente" de "ONG suspensa" é decisão de produto, e
    não vazamento.
- Dependência nova (`convex-helpers`) no caminho crítico de segurança.

## Referências

- [`docs/arquitetura-multi-tenant.md`](../arquitetura-multi-tenant.md), seções 2.2.1–2.2.4 e 2.3.4 — comparação
  completa entre Convex e Postgres/Supabase.
- Convex Stack — *Authorization Best Practices* (stack.convex.dev/authorization),
  padrão de customFunctions por time/organização.
- Convex Stack — *Row Level Security* (stack.convex.dev/row-level-security).
- `get-convex/convex-helpers` — módulos `customFunctions` e
  `server/rowLevelSecurity.ts`.
