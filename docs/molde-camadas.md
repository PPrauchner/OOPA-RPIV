# Como aplicar o molde de camadas num domínio

Guia das fatias do PRD #147, revisado para a forma DDD pelo PRD #162 (fatia A, #165). O
exemplo pronto é o agregado Organization: copie a forma dele, trocando os nomes.

## O fluxo

```
Tela → «controller» → «validator».save(raiz) → «repository».save(raiz) → banco
                            ↑ erro (DomainError) volta até a tela
```

Leitura não passa pelo validator: `controller → repository.findX()`.

A unidade é o **agregado**: uma raiz e, se houver, entidades internas que só mudam por
ela. A cadeia recebe sempre a raiz, nunca uma entidade interna solta (ADR 0004).

## Onde fica cada peça (exemplo: ONG)

| Papel | Arquivo de exemplo | O que faz |
|---|---|---|
| «controller» | `convex/platform.ts` (`createOrganization`, `suspendOrganization`), `convex/organization.ts` (`update`, `get`, `brand`) | Autenticação, permissão, escopo. Carrega ou monta a raiz, chama a operação dela, monta a cadeia, chama o primeiro elo, audita. **Sem `ctx.db`.** |
| «entity» raiz | `convex/domain/entities/Organization.ts` | Carrega o próprio `id`. `create` confere presença e formato; `fromDocument` reidrata sem revalidar; `toDocument` devolve os campos da tabela; operações (`suspend`, `reactivate`, `updateProfile`). |
| «entity» interna | `convex/domain/entities/OrganizationProfile.ts` | Tabela e mapeadores próprios, mas **sem repository**: muda só pela raiz. |
| `<Agregado>Writer` | `convex/domain/repositories/OrganizationWriter.ts` | Interface comum da cadeia: `save` e, se o agregado admite alteração, `update`. |
| `<Agregado>Lookup` | `convex/domain/repositories/OrganizationLookup.ts`, `BairroLookup.ts` | Interface de consulta que as regras usam. É como um agregado consulta outro sem tocar o banco. |
| «validator» | `convex/domain/validation/OrganizationValidator.ts` | Implementa o `Writer`. Roda as regras de contexto do que a operação muda e, se passar, chama `this.next`. |
| cadeia de regras | `convex/domain/validation/organizationDataValidator.ts` | Elos `<Regra>DataValidator` com o que depende do banco (unicidade, referência ativa). |
| «repository» | `convex/repositories/OrganizationRepository.ts` | Implementa o `Writer` e o `Lookup`. Carrega e grava **todas** as tabelas do agregado. Único que toca o `db`. |

"Service" fica reservado para *Domain Service* (`convex/domain/services/`): regra pura e
sem estado que envolve mais de um agregado. Não é nome de elo da cadeia.

## Regras de agregado

- **Um repository por agregado.** Entidade interna não tem repository nem `Writer` próprio.
- **A raiz carrega a identidade.** `id` vazio antes do primeiro `save`; `fromDocument`
  preenche; `save` devolve o id novo; `Writer.update(raiz)` usa `raiz.id`. Não existe
  `<X>Record { id, document, entidade }`.
- **Entidade interna muda pela raiz.** Ex.: `organization.updateProfile(...)`, nunca
  um `profile` gravado por fora.
- **A raiz registra o que mudou** (`changes()`), e o repository grava só isso. Na ONG, isso
  é exigência: a ONG não pode alterar a própria linha em `organizations`
  (`lib/rowLevelSecurity.ts`), e suspender a ONG não pode regravar a ficha.
- **Campo de controle é projeção.** Quando o controller precisa de `_creationTime`,
  `criado_em`, `atualizado_em` ou do `_id` de uma tabela interna, pede ao repository uma
  projeção com nome próprio (`listSummaries`, `findProfileSummary`), não a entidade.

## Checklist

1. **Raiz e entidades internas** em `convex/domain/entities/<Entidade>.ts`
   - [ ] Documento derivado do schema: `Omit<Doc<"tabela">, "_id" | "_creationTime" | <campos de controle>>`
   - [ ] `toDocument()` usa `satisfies Record<keyof <Entidade>Document, unknown>` (o compilador acusa campo esquecido)
   - [ ] Uma entidade por tabela; a raiz guarda as internas
   - [ ] A raiz tem `id?`, preenchido por `fromDocument`
   - [ ] `create` confere presença e formato **na mesma ordem de antes** (o primeiro erro não pode mudar)
   - [ ] `fromDocument` usa `<ObjetoDeValor>.fromPersisted(...)`, nunca `create`
   - [ ] Regra de estado mora na raiz (ex.: `suspend()` recusa o que já está suspenso)
   - [ ] Operação da raiz marca o que mudou em `changes()`
   - [ ] Troca de estado que não mexe em campo único (situação, ativo/inativo) **não** passa pelo validator: `entidade.suspend()` → `repository.updateStatus(raiz)`, que grava só esse campo
   - [ ] Campo que hoje é gravado como digitado continua gravado como digitado (normalizar é mudança de regra)
2. **Interfaces** em `convex/domain/repositories/`
   - [ ] `<Agregado>Writer`: `save(raiz)` e, se houver alteração, `update(raiz)`
   - [ ] `<Agregado>Lookup`: a consulta que as regras precisam
3. **Regras** em `convex/domain/validation/<agregado>DataValidator.ts`
   - [ ] Só o que depende do banco ou de outro agregado; presença e formato já foram para a entidade
   - [ ] Os elos leem pela interface de consulta, nunca pelo `ctx.db`
4. **Validator** em `convex/domain/validation/<Agregado>Validator.ts`
   - [ ] `implements <Agregado>Writer`, recebe as consultas e o `next` no construtor
   - [ ] Roda as regras do que a operação mudou e só então chama `this.next.<operação>(...)`
   - [ ] Teste com consulta e `next` falsos: regra falhando **não** chama o próximo; tudo passando chama **uma vez**
5. **Repository** em `convex/repositories/<Agregado>Repository.ts`
   - [ ] Recebe o `db` no construtor; nunca obtém um por conta própria
   - [ ] **Não importa `_generated/server`**, nem só o tipo: o `db` é tipado com `DbReader`/`DbWriter` de `convex/repositories/database.ts` (que vêm de `convex/server`)
   - [ ] Gravação usa `requireWriter(this.db, "<Entidade>Repository")`, sem copiar a guarda para cada repository
   - [ ] `findById` devolve a raiz com as entidades internas
   - [ ] `save`/`update` gravam as tabelas do agregado; `update` só o que `changes()` aponta
   - [ ] Gravações acrescentam os campos de controle (`organization_id`, `criado_em`, `atualizado_por`...)
   - [ ] Teste de ida e volta via `convex-test`: `save` → `findById` devolve agregado equivalente, entidades internas incluídas, e dado antigo fora do formato carrega sem lançar
6. **Controller** (o módulo público, **sem renomear o arquivo**)
   - [ ] Nenhum `ctx.db`
   - [ ] Monta a cadeia: `const writer: <Agregado>Writer = new <Agregado>Validator(lookups..., repo)`
   - [ ] Funções de `lib/` usadas por outros domínios continuam exportadas e passam a delegar ao repository
7. **Verificação**
   - [ ] Suítes existentes (inclusive `*.isolation.test.ts` e `isolationContract.test.ts`) passam sem alteração
   - [ ] `npm run quality` verde

## Isolamento entre ONGs

Em módulos com `orgQuery`/`orgMutation`, o `ctx.db` que o controller entrega ao repository já é
o escopado da ONG ativa (ADR 0001). Por isso o repository **recebe** o `db` e nunca cria o seu:
assim ele herda o isolamento sem precisar saber dele.
