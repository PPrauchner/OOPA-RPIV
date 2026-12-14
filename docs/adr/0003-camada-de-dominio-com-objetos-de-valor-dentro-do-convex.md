# ADR 0003 — Camada de domínio com objetos de valor dentro do Convex, compartilhada com o frontend

**Data:** 01/11/2026
**Status:** aceita
**Contexto da decisão:** devolutiva do professor de RP IV; grill
`docs/grills_logs/refatoracao-oo-validacao.md`; PRD #130

---

## Contexto

A regra de formato de CPF, CNPJ, RG, telefone, e-mail, CEP, microchip, slug e cor
de marca vivia em três lugares que já divergiam. No backend, as funções `isValid*`
e `normalize*` de `convex/domainValidators.ts` eram aplicadas pelas mutations. No
frontend, `src/lib/validations.ts` reimplementava os mesmos algoritmos com outra
assinatura e outra lista de mensagens, e a formatação para exibição ficava em
`src/lib/masks.ts`. Todos esses campos eram `string` soltas, sem classe de
domínio.

O professor pediu propriedades como objetos dentro de classes específicas,
validação que não dependa da UI e camadas separadas.

## Decisão

**Os objetos de valor e as entidades vivem em `convex/domain/`, como TypeScript
puro, e o frontend os importa diretamente. O schema do Convex não muda.**

- `convex/domain/` não importa `convex/_generated/server`, `ctx`, React nem
  `convex/lib/`. Uma regra `no-restricted-imports` no ESLint garante a fronteira.
  É essa pureza que permite ao frontend importar o domínio, como já importa
  `convex/_generated/`.
- As cadeias de `DataValidator` ficam fora dessa pasta, em `convex/validation/`.
  Seus elos consultam o banco, por isso são só do backend.
- O objeto de valor existe na memória, não no banco. O banco continua guardando
  `string` e os campos de endereço planos (`endereco_*`). A conversão acontece
  na fronteira da entidade (`fromDocument`/`toDocument`).
- Os validators `v.*` (uniões de literais, contratos de `args`/`returns`)
  continuam em `domainValidators.ts`. Eles são contrato do Convex, não regra de
  domínio.

## Opções consideradas

- **Pasta `shared/` na raiz, fora de `convex/`.** No diagrama de pacotes, as
  camadas ficariam mais separadas visualmente. Foi rejeitada porque exigiria
  ajustar o bundling do Convex, os dois `tsconfig` e o ESLint para importar
  código de fora da pasta do backend, um custo sem ganho funcional.
- **Manter uma cópia da validação no frontend.** Foi rejeitada porque é o
  defeito que motivou a mudança: as cópias já tinham divergido.
- **Persistir objetos de valor como objetos aninhados no schema** (por exemplo,
  `endereco: { ... }` no lugar de `endereco_*`). Foi rejeitada porque exigiria
  migrar dados em produção, mexer nos índices por CPF e RG escopados por ONG e
  arriscar o contrato de isolamento (ADR 0001), sem nenhum ganho para o
  modelo orientado a objetos.
- **Camada de repositório sobre `ctx.db`.** Foi rejeitada porque o `ctx.db` já é
  a abstração de persistência e já carrega o isolamento entre ONGs. Envolvê-lo
  seria cerimônia e um segundo lugar onde o escopo da ONG poderia falhar.

## Consequências

- A regra de formato tem um dono só. O frontend chama a validação do objeto de
  valor para mostrar o erro de campo, com a mesma regra e a mesma mensagem que o
  backend aplica.
- Importar `ctx`, `_generated/server` ou `convex/lib/` dentro de `convex/domain/`
  quebra o lint. Se um objeto de valor ou uma entidade precisar do banco, a
  regra vai para um elo de `DataValidator`, nunca para a entidade.
- As entidades não conhecem persistência nem ONG. O escopo da ONG continua com
  `orgQuery`/`orgMutation` e com o contrato de isolamento.
- Quem ler o schema não encontra `Cpf` nem `Address`. O tipo rico só existe da
  entidade para dentro, e é intencional.
