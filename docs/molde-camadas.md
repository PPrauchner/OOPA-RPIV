# Como aplicar o molde de camadas num domínio

Guia das fatias 1 a 5 do PRD #147. O exemplo pronto é a Organização (fatia 0, #148):
copie a forma dela, trocando os nomes.

## O fluxo

```
Tela → «controller» → «validator».save(entidade) → «repository».save(entidade) → banco
                            ↑ erro (DomainError) volta até a tela
```

Leitura não passa pelo validator: `controller → repository.findX()`.

## Onde fica cada peça (exemplo: ONG)

| Papel | Arquivo de exemplo | O que faz |
|---|---|---|
| «controller» | `convex/platform.ts` (`createOrganization`, `suspendOrganization`), `convex/organization.ts` (`update`, `get`, `brand`) | Autenticação, permissão, escopo. Monta a entidade e a cadeia, chama o primeiro elo, audita. **Sem `ctx.db`.** |
| «entity» | `convex/domain/entities/Organization.ts`, `OrganizationProfile.ts` | `create` confere presença e formato; `fromDocument` reidrata sem revalidar; `toDocument` devolve os campos da tabela; operações de estado (`suspend`, `reactivate`). |
| «service» | `convex/domain/services/OrganizationService.ts` | Interface comum da cadeia (`save`, `update`) + interface de consulta que as regras usam (`OrganizationLookup`). |
| «validator» | `convex/domain/validation/OrganizationValidator.ts` | Implementa o service. Roda a cadeia de regras de contexto e, se passar, chama `this.next`. |
| cadeia de regras | `convex/domain/validation/organizationDataValidator.ts` | Elos `<Regra>DataValidator` com o que depende do banco (unicidade, referência ativa). |
| «repository» | `convex/repositories/OrganizationRepository.ts` | Implementa o service e a interface de consulta. Único que toca o `db`. |

## Checklist

1. **Entidade** em `convex/domain/entities/<Entidade>.ts`
   - [ ] Documento derivado do schema: `Omit<Doc<"tabela">, "_id" | "_creationTime" | <campos de controle>>`
   - [ ] `toDocument()` usa `satisfies Record<keyof <Entidade>Document, unknown>` (o compilador acusa campo esquecido)
   - [ ] Uma entidade por tabela
   - [ ] `create` confere presença e formato **na mesma ordem de antes** (o primeiro erro não pode mudar)
   - [ ] `fromDocument` usa `<ObjetoDeValor>.fromPersisted(...)`, nunca `create`
   - [ ] Regra de estado mora na entidade (ex.: `suspend()` recusa o que já está suspenso)
   - [ ] Troca de estado que não mexe em campo único (situação, ativo/inativo) **não** passa pelo validator: `entidade.suspend()` → `repository.updateStatus(...)`, que grava só esse campo
   - [ ] Campo que hoje é gravado como digitado continua gravado como digitado (normalizar é mudança de regra)
2. **Service** em `convex/domain/services/<Entidade>Service.ts`
   - [ ] As operações de escrita do domínio (`save`, `update`...)
   - [ ] A interface de consulta que as regras precisam (`<Entidade>Lookup`)
3. **Regras** em `convex/domain/validation/<entidade>DataValidator.ts`
   - [ ] Só o que depende do banco ou de outra entidade; presença e formato já foram para a entidade
   - [ ] Os elos leem pela interface de consulta, nunca pelo `ctx.db`
4. **Validator** em `convex/domain/validation/<Entidade>Validator.ts`
   - [ ] `implements <Entidade>Service`, recebe a consulta e o `next` no construtor
   - [ ] Valida e só então chama `this.next.<operação>(...)`
   - [ ] Teste com consulta e `next` falsos: regra falhando **não** chama o próximo; tudo passando chama **uma vez**
5. **Repository** em `convex/repositories/<Entidade>Repository.ts`
   - [ ] Recebe o `db` no construtor; nunca obtém um por conta própria
   - [ ] **Não importa `_generated/server`**, nem só o tipo: o `db` é tipado com `DbReader`/`DbWriter` de `convex/repositories/database.ts` (que vêm de `convex/server`)
   - [ ] Gravação usa `requireWriter(this.db, "<Entidade>Repository")`, sem copiar a guarda para cada repository
   - [ ] Leituras devolvem a entidade (e o documento, se o controller precisar de campos de controle)
   - [ ] Gravações acrescentam os campos de controle (`organization_id`, `criado_em`, `atualizado_por`...)
6. **Controller** (o módulo público, **sem renomear o arquivo**)
   - [ ] Nenhum `ctx.db`
   - [ ] Monta a cadeia: `const service: <Entidade>Service = new <Entidade>Validator(repo, repo)`
   - [ ] Funções de `lib/` usadas por outros domínios continuam exportadas e passam a delegar ao repository
7. **Verificação**
   - [ ] Suítes existentes (inclusive `*.isolation.test.ts` e `isolationContract.test.ts`) passam sem alteração
   - [ ] `npm run quality` verde

## Isolamento entre ONGs

Em módulos com `orgQuery`/`orgMutation`, o `ctx.db` que o controller entrega ao repository já é
o escopado da ONG ativa (ADR 0001). Por isso o repository **recebe** o `db` e nunca cria o seu:
assim ele herda o isolamento sem precisar saber dele.
