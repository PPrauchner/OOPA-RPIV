# Grill — Revisão de lacunas do PRD #162 (DDD)

Início: 2026-11-22

Tema: lacunas de design e de planejamento do PRD #162, encontradas ao conferir
o grill `ddd-cadeia-e-orm` contra o código de `develop` e os PRs #149, #156 e
#158. Só entram aqui os pontos que exigiram decisão; o resto foi corrigido
direto no corpo do PRD.

## R1 — Bug do Óbito

**P:** `HISTORY_AFFECTING_TYPE_NAMES` (`convex/lib/occurrences.ts`) tem `"Obito"`
sem acento, mas o tipo semeado é `"Óbito"`. Registrar óbito pela tela de
ocorrências não encerra a guarda nem marca o animal como `falecido`, e nenhum
teste cobre isso. O que fazer, num PRD que promete preservar comportamento?

**R:** Corrigir antes. Issue de bug separada, com teste que reproduz, mesclada
antes da fatia B. A refatoração parte do comportamento certo, e o Domain
Service testa todas as linhas da tabela do glossário.

## R2 — Castração cria guardião sem guarda

**P:** Ao concluir uma castração sem animal, `castration.ts` cria o `Dog` com
`pessoa_atual_id` igual ao solicitante, mas não abre guarda. A invariante "o
guardião espelha a guarda vigente" já é falsa no código e nos dados. Como a
raiz `Dog` trata isso?

**R:** A invariante da raiz passa a ser: no máximo uma guarda vigente; havendo
guarda vigente, o guardião é a pessoa dela. Guardião sem guarda é estado
legado, tolerado no carregamento. A castração mantém o comportamento, e uma
issue separada decide se ela deve abrir guarda.

## R3 — Gravação depois do Domain Service

**P:** O PRD dizia que o controller grava o `Dog` "pelo `DogRepository`" depois
do Domain Service, pulando o `DogValidator`. Por onde passa essa gravação?

**R:** Sempre pela cadeia: `DogWriter` = `DogValidator` → `DogRepository`. O
validator roda só as regras de contexto ligadas ao que a operação muda (por
exemplo, o novo guardião existe e está ativo na ONG); uma adoção não revalida
o microchip, para dado legado não passar a impedir a operação.

## R4 — Identidade da entidade

**P:** As entidades não têm id, e os repositories dos PRs devolvem
`{ id, document, entidade }`. `Occurrence.rectify` e as linhas de guarda
precisam do id. Onde fica a identidade?

**R:** Na entidade. Toda entidade tem `id?: Id<tabela>` (vazio antes do
primeiro `save`); `fromDocument` preenche. `Writer.update(raiz)` usa `raiz.id`.
O `<X>Record` some; quando o controller precisa de campo de controle, pede uma
projeção ao repository.

## R5 — Pasta das interfaces

**P:** As interfaces «service» e `<X>Lookup` moram em `convex/domain/services/`,
onde o Domain Service iria. Onde ficam?

**R:** `<Agregado>Writer` e `<Agregado>Lookup` vão para
`convex/domain/repositories/` (em DDD a interface do repository é do Domínio;
a implementação fica em `convex/repositories/`). `convex/domain/services/` fica
só para Domain Services.

## R6 — Denúncia pública no escopo

**P:** O #153 declara `publicReports.ts` fora do #147, mas o #162 punha
`PublicReport` na fatia E e usava a conversão de denúncia como exemplo (US19).
Ela entra?

**R:** Só a conversão entra. A mutation de conversão coordena `PublicReport` e
`Occurrence` e grava a ocorrência pelo `OccurrenceWriter`, na fatia da
ocorrência, para não haver segunda rota de escrita da ocorrência. O resto do
portal (envio anônimo, listagem, descarte) continua fora, como no #147.

## R7 — Fatiamento

**P:** A fatia C juntava ocorrência, adoção e conversão de denúncia, e a E
juntava sete áreas, contra a calibragem do projeto. Como organizar?

**R:** Reaproveitar as fatias #150–#154 do #147. Sub-issues novas do #162 só
para o que não tem casa: A (`Writer` + agregado Organization, ajusta #148),
B (Dog + guarda + Domain Service, ajusta #151) e F (documentação). O resto vira
critério de aceite acrescentado às fatias existentes: #150 (Person, Bairro),
#151 (castração), #152 (adoção como controller, `AdoptionTerms`,
acompanhamento), #153 (Occurrence, retificação, conversão de denúncia, resgate,
tipos de ocorrência) e #154 (ServiceAppointment, catálogos). A fatia E deixa
de existir.

## R8 — Relações do mapa de contextos

**P:** O PRD listava contextos e subdomínios sem relações, e o agregado
`Organization` é escrito na Plataforma (criar, suspender) e na Gestão da ONG
(perfil). Como documentar?

**R:** Com relações explícitas, sem mudar código. Plataforma ↔ Gestão da ONG:
*Shared Kernel* (o agregado `Organization`, perfil incluído). Portal público →
Gestão da ONG: *Customer/Supplier* (o Portal fornece a denúncia; a Gestão a
converte). Identidade e acesso → todos: *Open Host Service*, com os demais
*Conformist*.

## Encerramento

Decididos pela recomendação, sem pergunta: o agregado `Dog` carrega só a guarda
vigente (o histórico é leitura de tela), e cada tabela é lida pelo repository
do agregado dono dela, com exceção declarada para exportações, relatórios,
busca e seeds, fora do escopo. Os demais achados (assinatura do Domain Service,
mapa de agregados, flag de microchip, issues #150–#154 desatualizadas, ADRs
não versionados) foram corrigidos direto no corpo do PRD #162.
