# Como aplicar o molde de camadas num domínio

Guia das fatias 1 a 5 do PRD #147. O exemplo pronto é a Organização (fatia 0 + 0b, #148):
copie a forma dela, trocando os nomes.

## O fluxo

```
Tela → «controller» → «composition root» → «validator».save(entidade) → «repository».save(entidade) → banco
  ↑                                                ↑ erro (ValidationException / PersistenceException) volta até a tela
  └─ getFieldErrors(error) mapeia cada código ao campo certo
```

Leitura não passa pelo validator: `controller → composition root → repository.findX()`.

## Onde fica cada peça (exemplo: ONG)

| Papel | Arquivo de exemplo | O que faz |
|---|---|---|
| «controller» | `convex/platform.ts` (`createOrganization`, `suspendOrganization`, `reactivateOrganization`), `convex/organization.ts` (`update`, `get`, `brand`) | Autenticação, permissão, escopo. Pede os serviços à composition root (sem `new` e sem `ctx.db`), chama a entidade/serviço e audita. |
| «composition root» | `convex/composition/organizationServices.ts` (`organizationServices(ctx)`) | IoC manual por domínio: monta repositories (com `ctx.db`) → validators → services e resolve relações de entrada para entidades. |
| «entity» | `convex/domain/entities/Organization.ts`, `OrganizationProfile.ts`, `Bairro.ts` | Construtor privado recebendo um objeto `props`. `create` reúne **todos** os erros de presença e formato numa `ValidationException`; `fromDocument` reidrata sem revalidar; `toDocument` devolve os campos próprios da tabela; operações de estado (`suspend`, `reactivate`). |
| «service» | `convex/domain/services/OrganizationService.ts`, `OrganizationProfileService.ts` | Interface comum da cadeia (`save`, `update`) + interface de consulta que as regras usam (`OrganizationLookup`, `BairroLookup`). |
| «validator» | `convex/domain/validation/OrganizationValidator.ts`, `OrganizationProfileValidator.ts` | Implementa o service. Roda a cadeia de regras de contexto via `validateAll` e, se passar, chama `this.next`. |
| cadeia de regras | `convex/domain/validation/organizationDataValidator.ts` | Elos sem estado `<Regra>DataValidator` (ex.: `ORGANIZATION_RULES_CHAIN`) com o que depende do banco (unicidade, referência ativa). |
| «repository» | `convex/repositories/OrganizationRepository.ts`, `OrganizationProfileRepository.ts` | Implementa o service e a interface de consulta. Único que toca o `db`. Atua como Data Mapper entre chaves estrangeiras (`bairro_id`) e objetos de domínio (`Bairro`) e converte falhas do banco em `PersistenceException`. |

## Exceções e erros de validação

- **`FieldError`** (`{ field, code, message }`) e **`DomainError`** (`convex/errors.ts`): `DomainError` aceita lista opcional `errors?: FieldError[]`, preservando compatibilidade com quem só usa `{ code, message }`.
- **`ValidationException`**: estende `DomainError` com código `VALIDATION_ERROR`, carrega toda a lista `errors` e mantém `data.message` igual à primeira mensagem (compatível com testes legados).
- **`PersistenceException`**: código `PERSISTENCE_ERROR`. Os repositories embrulham falhas de `insert`/`patch` numa mensagem amigável, sem vazar detalhes técnicos do banco.
- **Entidades e `validateAll`**: `create` acumula todos os erros de presença/formato antes de lançar; `DataValidator.validateAll` percorre todos os elos da cadeia e junta todos os erros de contexto (ex.: `SLUG_DUPLICADO`, `CNPJ_DUPLICADO`, `BAIRRO_INATIVO`). O `validate` antigo permanece disponível para domínios ainda não migrados.
- **Front-end (`src/lib/auth-errors.ts`)**: `getFieldErrors(error)` lê `error.data.errors` e traduz cada código pelo catálogo imutável de mensagens (`ERROR_CODE_MESSAGES`), devolvendo `{ [field]: mensagemAmigável }` sem adivinhar campo por substring.

## Data Mapper (relacionamentos)

- Entidades guardam **objetos de domínio**, nunca `_id` de tabela relacionada (ex.: `OrganizationProfile` guarda `bairro?: Bairro`, não `bairroId` nem `bairro_id`).
- Controllers também não manipulam `bairro_id`: em `organization.get`, a controller lê `profile.bairro?.nome ?? null`.
- O repository faz o mapeamento objeto-relacional:
  - **Leitura**: lê `bairro_id` do documento, busca o registro via `BairroLookup` e monta `OrganizationProfile.fromDocument(doc, bairro)`.
  - **Gravação**: converte `profile.bairro` de volta em `bairro_id` ao montar o payload da tabela `organization_settings`.

## IoC e decisão sobre Singleton no Convex

- **Por que repositories não são Singleton**: o Convex não possui container de DI e cada execução de query/mutation recebe um `ctx.db` novo. Em módulos com `orgQuery`/`orgMutation`, esse `ctx.db` já vem envelopado com o isolamento por ONG (ADR 0001). Guardar um repository em Singleton vazaria o `db` (e os dados) de uma ONG para outra.
- **Composition root por domínio**: cada domínio expõe uma fábrica por requisição (ex.: `organizationServices(ctx)`) que instancia repositories, injeta-os nos validators e entrega os serviços prontos para a controller (que nunca dá `new` em repositories/validators).
- **Onde usar Singleton**: apenas no que não depende da requisição nem retém `ctx.db`, como o catálogo estático de mensagens (`ERROR_CODE_MESSAGES`) e cadeias de regras sem estado (`ORGANIZATION_RULES_CHAIN`, `ORGANIZATION_PROFILE_RULES_CHAIN`).

## Checklist

1. **Entidade** em `convex/domain/entities/<Entidade>.ts`
   - [ ] Construtor privado recebendo um objeto `<Entidade>Props`; `create` e `fromDocument` como Factory Methods
   - [ ] Documento derivado do schema: `Omit<Doc<"tabela">, "_id" | "_creationTime" | <campos de controle/relação>>`
   - [ ] `toDocument()` usa `satisfies Record<keyof <Entidade>Document, unknown>` (o compilador acusa campo esquecido)
   - [ ] Uma entidade por tabela; relacionamentos modelados como objetos de domínio, sem `<relacao>_id` na entidade
   - [ ] `create` confere presença e formato **na mesma ordem de antes** e reúne **todos** os erros numa única `ValidationException`
   - [ ] `fromDocument` usa `<ObjetoDeValor>.fromPersisted(...)`, nunca `create`
   - [ ] Regra de estado mora na entidade (ex.: `suspend()` recusa o que já está suspenso)
   - [ ] Campo que hoje é gravado como digitado continua gravado como digitado (normalizar é mudança de regra)
2. **Service** em `convex/domain/services/<Entidade>Service.ts`
   - [ ] As operações de escrita do domínio (`save`, `update`...)
   - [ ] A interface de consulta que as regras precisam (`<Entidade>Lookup`)
3. **Regras** em `convex/domain/validation/<entidade>DataValidator.ts`
   - [ ] Só o que depende do banco ou de outra entidade; presença e formato já foram para a entidade
   - [ ] Elos sem estado (Singleton seguro), lendo pela interface de consulta recebida no contexto, nunca por `ctx.db`
4. **Validator** em `convex/domain/validation/<Entidade>Validator.ts`
   - [ ] `implements <Entidade>Service`, recebe a consulta e o `next` no construtor
   - [ ] Roda `validateAll` e só então chama `this.next.<operação>(...)`
   - [ ] Teste com consulta e `next` falsos: regra falhando **não** chama o próximo; múltiplas falhas devolvem todos os `FieldError`s; tudo passando chama **uma vez**
5. **Repository (Data Mapper)** em `convex/repositories/<Entidade>Repository.ts`
   - [ ] Recebe o `db` no construtor (nunca Singleton); nunca obtém um `db` por conta própria
   - [ ] Só importa **tipos** de `_generated/server` (`DatabaseReader`, `DatabaseWriter`)
   - [ ] Converte chaves estrangeiras (`*_id`) em objetos de domínio na leitura e faz o caminho inverso na gravação
   - [ ] Embrulha falhas de escrita do banco em `PersistenceException`, sem vazar mensagem técnica
   - [ ] Gravações acrescentam os campos de controle (`organization_id`, `criado_em`, `atualizado_por`...)
6. **Composition root & Controller**
   - [ ] Fábrica de composição do domínio (ex.: `convex/composition/<dominio>Services.ts`) monta repository → validator → service
   - [ ] Controller sem `ctx.db`, sem `new` de repository/validator e sem `*_id` de relacionamentos mapeados
   - [ ] Funções de `lib/` usadas por outros domínios continuam exportadas e delegam à composition root
7. **Front-end & Verificação**
   - [ ] Telas usam `getFieldErrors(error)` para apontar cada erro no campo certo sem procurar nomes no texto
   - [ ] Suítes existentes (inclusive `*.isolation.test.ts` e `isolationContract.test.ts`) passam sem alteração
   - [ ] `npm run quality` verde

## Isolamento entre ONGs

Em módulos com `orgQuery`/`orgMutation`, o `ctx.db` que o controller entrega à composition root (e dela ao repository) já é
o escopado da ONG ativa (ADR 0001). Por isso o repository **recebe** o `db` por requisição e nunca é Singleton nem cria o seu:
assim ele herda o isolamento sem precisar saber dele.
