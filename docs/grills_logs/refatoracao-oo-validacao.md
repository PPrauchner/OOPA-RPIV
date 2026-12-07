# Grill — Refatoração OO: classes de domínio, dataValidator e camadas

Início: 2026-11-01 12:54

## Pedido de partida

- Refatorar as propriedades para que se tornem objetos dentro de classes específicas
- Classes bem definidas com as suas operações
- Validações não devem ser feitas apenas na interface de usuário
- Padrão de projeto: Cadeia de Responsabilidade
- Usar a nomenclatura `dataValidator`
- Verificar se já não existe validação fora da interface de usuário
- Separar melhor os arquivos nas camadas

## Achados do código (antes da primeira pergunta)

- Validação de formato **já existe no backend**: `convex/domainValidators.ts`
  (`isValidCpf`, `isValidCnpj`, `isValidPhone`, `isValidEmail`, `isValidCep`,
  `isValidRg`, `isValidMicrochip`, `isValidBrandColor` + `normalize*` +
  `VALIDATION_MESSAGES`), aplicada em `convex/lib/people.ts`, `lib/dogs.ts`,
  `organization.ts`, `platform.ts`, `users.ts`.
- **Duplicada no frontend**: `src/lib/validations.ts` reimplementa os mesmos
  algoritmos (`validateCpf` etc.) com outra assinatura; as duas
  `VALIDATION_MESSAGES` divergem (slug só no front, brandColor só no back).
  Regex de slug também duplicado em `convex/lib/organizations.ts`.
- Nenhuma classe de domínio; única classe é `DomainError` (`convex/errors.ts`).
- ~120 `throw validationError(...)` no backend, maioria regra de negócio.
- Páginas de formulário com 400–600 linhas, validação e estado juntos.

## Perguntas e respostas

**P1:** De onde vem a lista e qual o alcance — (a) critério de avaliação de RP IV, estrutura visível e demonstrável em áreas representativas, ou (b) refatoração do sistema inteiro?
**R1:** Devolutiva do professor (anotações da conversa com ele). Alcance (a). Prazo: ~5 semanas.

**P2:** "Propriedades viram objetos dentro de classes específicas" = objetos de valor (Cpf, Cnpj, Rg, Phone, Email, Cep, Address, Microchip, Slug, BrandColor) compondo entidades (Person, Dog, Organization), com o schema Convex inalterado (conversão na entrada/saída)?
**R2:** Sim, bate com o que o professor quis dizer.

**P3:** Divisão entre objeto de valor e Cadeia de Responsabilidade — objeto de valor guarda a invariante de um campo isolado (sem banco); cadeia de `DataValidator` guarda as regras da operação (obrigatoriedade, combinação, unicidade/bairro ativo via banco), com um elo que delega aos construtores dos objetos de valor?
**R3:** Concordo com essa divisão.

**P4:** Onde mora a camada de domínio — `convex/domain/` (TS puro: valueObjects + entities, sem import de `_generated/server`, importável pelo front) e `convex/validation/` (cadeia de `DataValidator`, só backend, usa `ctx.db`)? O front reaproveita os objetos de valor e `src/lib/validations.ts` + formatação de `masks.ts` somem?
**R4:** Concordo com a localização em `convex/domain`.

**P5:** O que significa "usar a nomenclatura dataValidator" — (1) nome da abstração da cadeia (`DataValidator<T>`, elos `<Regra>DataValidator`, cadeias `<entidade>DataValidator`), (2) só renomear `domainValidators.ts`, ou (3) nome da variável na mutation?
**R5:** Não sabe o que o professor quis dizer — **pendência**, confirmar com o professor. (Provisório: leitura 1, que é renomeação barata se mudar.)

**P6:** "Separar melhor nas camadas" = quatro camadas nomeadas, cada pasta em exatamente uma — Apresentação (`src/`), Aplicação (`convex/<area>.ts`, fina), Domínio (`convex/domain/` + `convex/validation/`), Infraestrutura (`convex/lib/`) — aplicadas às três áreas (Pessoa, Animal, ONG), com diagrama de pacotes atualizado; sem camada de repositório sobre `ctx.db` e sem quebrar páginas grandes do front?
**R6:** Concordo com as quatro camadas.

(Decidido por padrão, sem pergunta: a cadeia para no primeiro erro — preserva o contrato `validationError`/`conflict` atual.)

**P7:** Operações das entidades — critério "operação pura sobre o próprio estado entra na entidade; banco, permissão e ONG ficam fora". Person: create/fromDocument/toDocument/snapshot/alertLevel; Dog: create/fromDocument/toDocument/changeStatus; Organization: create/fromDocument/toDocument/isOperational/suspend/reactivate. Entidades ignorantes de persistência e de tenant.
**R7:** Concordo com o critério e com a lista.

**P8:** Refatoração pura (comportamento observável inalterado, testes atuais passam sem alteração; lacunas como "falecido pode voltar para a ONG?" viram issues separadas) ou refatorar e corrigir junto? Achado: `dogs.changeStatus` aceita qualquer transição; única regra é "mesmo status → no-op sem auditoria". Exceção aceita: unificação dos textos de mensagem front/back.
**R8:** Concordo com a refatoração pura.

**P9:** Fatiamento em 6 issues (1 Pessoa — fatia completa com a base `DataValidator`; 2 Animal; 3 ONG; 4 fim da duplicação front/back; 5 documentação de RP IV; 6 lacuna de transições de situação do animal, needs-triage) + PRD como issue-mãe?
**R9:** Gerar só o PRD via `/to-prd`, bem completo. As issues serão criadas por outro agente junto com o usuário.

**P10 (do /to-prd):** Costuras de teste — (1) funções públicas via convex-test, suítes atuais e de isolamento inalteradas, cadeias testadas pela mutation; (2) objetos de valor; (3) operações das entidades; (4) classe base DataValidator com elos falsos; (5) telas via Testing Library, com testes novos para PersonFormPage e DogFormPage; (6) fronteira do Domínio via lint.
**R10:** Concordo com as costuras.

## Resultado

PRD publicado como issue #130 (`ready-for-agent`, `enhancement`, `P1`). Sub-issues ficam para outro agente, junto com o usuário.
Pendência aberta: significado de "nomenclatura dataValidator" — confirmar com o professor.
