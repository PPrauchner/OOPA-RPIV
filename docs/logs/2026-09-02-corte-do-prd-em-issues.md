# Log de decisões — corte do PRD do multi-tenant em issues

**Data:** 02/09/2026 · **Método:** sessão de `/to-issues` sobre o PRD publicado
**Fonte:** o PRD em [#6](https://github.com/PPrauchner/OOPA-RPIV/issues/6), o log
de decisões de [01/09/2026](./2026-09-01-grill-multi-tenant.md) (D01–D12, Q01) e
o [ADR 0001](../adr/0001-isolamento-multi-tenant-no-convex.md).
**Resultado:** 52 issues, #8 a #59, publicadas no GitHub Issues deste repositório.

Este log registra **como o trabalho foi cortado e por quê**. O *o quê* está nas
issues; o *porquê do sistema* está no log de 01/09 e no ADR. A tabela de
dependências no fim é o mapa que diz o que pode começar e quando.

---

## D13 — Uma fatia é vertical por domínio, nunca por camada

**Decisão.** Cada issue atravessa schema, backend, tela e testes de um único
domínio. Não existe issue "fazer o schema", "fazer as telas" ou "escrever os
testes".

**Por quê.** São 6 pessoas em paralelo por pelo menos 4 semanas (D12). Corte por
camada colocaria duas pessoas no mesmo arquivo na mesma semana; corte por domínio
mantém cada uma no seu canto. É também o que `work-calibration.md` já dizia:
*agrupe por domínio, não por camada*.

**Exceção declarada.** A fundação (#14–#19) **é horizontal, de propósito** — é
infraestrutura de isolamento, e fatiá-la verticalmente entregaria isolamento pela
metade, que é pior que nenhum.

## D14 — Fatias pequenas: 52 issues, de um a três dias cada

**Decisão.** Preferir muitas fatias finas a poucas grossas. As seis lanes do PRD
viraram de 5 a 9 issues cada, em vez de uma issue por lane.

**Por quê.** Issue de uma semana não é agarrável: quem pega não consegue terminar
antes da próxima aula, e o progresso fica invisível até o fim. Fatia de um a três
dias fecha, é revisável e mostra avanço. Com 6 pessoas × 4 semanas, 52 issues dão
cerca de duas por pessoa por semana.

## D15 — Cada fatia carrega os próprios testes de isolamento

**Decisão.** Não existe issue de testes. Todo critério de aceitação inclui as três
formas de asserção — **não lista, não abre, não altera** — e `npm run quality`.

**Por quê.** É a decisão de teste do PRD levada ao corte: teste escrito depois é
teste que não se escreve. O helper de contrato entregue em #18 é o que impede que
"cada lane escreve os próprios testes" vire dezenas de testes copiados que
divergem entre si.

## D16 — HITL só onde a máquina não fecha sozinha

**Decisão.** Quatro issues não levam `ready-for-agent`: #8 (mesclar branches de
outras pessoas), #10 (remodelar os diagramas de classes), #13 (criar deployment e
distribuir segredos) e #32 (validar a rampa de cor no olho, sob sol). As outras 48
são AFK.

**Por quê.** Todas as quatro dependem de julgamento ou credencial humana. O resto
tem critério de aceitação verificável e portão de qualidade — não precisa de
alguém olhando.

## D17 — A documentação corre em paralelo à fundação, e #8 abre a fila

**Decisão.** As cinco issues de documentação (#8–#12) não dependem da fundação e
começam no primeiro dia. **#8 — consolidar as cinco branches em `develop` — é
pré-requisito de #13**, e portanto do código inteiro.

**Por quê.** A fundação é gargalo e cabe em pouca gente; deixar cinco pessoas
esperando seria desperdício (D12). E copiar o código sobre uma base de
documentação inconsistente — cinco branches nunca mescladas e a arquitetura só em
`main` — cria retrabalho garantido.

**Consequência desconfortável:** o caminho crítico começa numa issue HITL. Quanto
mais tarde #8 fechar, mais tarde tudo começa.

## D18 — A fundação comporta duas pessoas depois de #16

**Decisão.** A cadeia #13 → #14 → #15 → #16 é serial. A partir de #16 ela abre em
dois ramos independentes: **#17** (ONG ativa na autenticação) e **#18** (fixtures
e contrato de isolamento, que depois libera #19).

**Por quê.** É o que a D12 previu ao dimensionar a fundação para duas pessoas. As
lanes não começam antes de #18 porque sem o contrato de isolamento elas não
conseguem afirmar o que precisam afirmar.

## D19 — O que não virou issue

**Decisão.** Nada de *Out of Scope* virou issue, e **a Q01 (transferência de
animal entre ONGs) também não**.

**Por quê.** A Q01 segue em aberto e será decidida com os demais integrantes. Ela
não bloqueia a fundação nem as lanes 1, 2, 5 e 6; se a resposta for "existe
transferência com aceite das duas ONGs", é escopo novo na lane 3, não ajuste de
issue existente.

---

## As 52 issues e suas dependências

`AFK` = pronta para implementação por agente (label `ready-for-agent`).
`HITL` = precisa de pessoa.

### Documentação — começa no primeiro dia, em paralelo à fundação

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #8 | Consolidar a documentação de RP IV em develop | — | HITL |
| #9 | Corrigir UC02, UC08 e UC09 conforme as decisões de multi-tenant | #8 | AFK |
| #10 | Atualizar os diagramas de classes com a raiz do tenant e o vínculo | #8 | HITL |
| #11 | Repriorizar RNF05 e RNF06 na priorização MoSCoW | #8 | AFK |
| #12 | Atualizar a arquitetura: cardinalidade, roteamento e nota de base vazia | #8 | AFK |

### Fundação — bloqueia todas as lanes

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #13 | Copiar o código de oopa para este repositório e apontar para deployment Convex próprio | #8 | HITL |
| #14 | Tabelas organizations e memberships: as permissões passam a ser do vínculo | #13 | AFK |
| #15 | organization_id obrigatório e índices compostos nas tabelas de domínio | #14 | AFK |
| #16 | Builders orgQuery/orgMutation, wrappers de banco e regra de ESLint do isolamento | #15 | AFK |
| #17 | Resolução da ONG ativa na autenticação | #16 | AFK |
| #18 | Seam de fixtures com duas ONGs povoadas e o contrato de isolamento | #16 | AFK |
| #19 | Seed de desenvolvimento com duas ONGs povoadas | #18 | AFK |

### Lane 1 — auth, equipe e vínculos

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #20 | Convite de e-mail novo: conta inativa, vínculo com permissões e senha definida pela pessoa | #18 | AFK |
| #21 | Convite de e-mail com conta existente: cria só o vínculo, pendente até o aceite | #20 | AFK |
| #22 | Equipe da ONG: permissões locais e desativação de vínculo sem derrubar a conta | #20 | AFK |
| #23 | Aplicar modelo de permissão da ONG no convite | #20 | AFK |
| #24 | Seletor de ONG ativa e troca de organização sem logout | #17 | AFK |
| #25 | Atributos da conta e do vínculo: veterinário na conta, alerta de resgate no vínculo | #20 | AFK |

### Lane 2 — plataforma e marca

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #26 | Console da plataforma: cadastrar ONG com slug e CNPJ únicos | #18 | AFK |
| #27 | Provisionamento copia catálogos e deixa os bairros vazios | #26 | AFK |
| #28 | Convidar e reenviar o convite do primeiro coordenador da ONG | #26, #20 | AFK |
| #29 | Suspender e reativar ONG preservando os dados | #26 | AFK |
| #30 | Administrador da plataforma sem vínculo e sem acesso a dado de domínio | #26 | AFK |
| #31 | Marca por ONG: logo, nome exibido e cor em organization_settings | #18 | AFK |
| #32 | Derivar a rampa de cor do matiz de marca preservando os contrastes | #31 | HITL |
| #33 | Aplicar a marca da ONG ativa em toda a aplicação | #31, #24 | AFK |

### Lane 3 — animais e pessoas

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #34 | Animais escopados por ONG sob o contrato de isolamento | #18 | AFK |
| #35 | Microchip: busca e unicidade dentro da ONG | #34 | AFK |
| #36 | Pessoas escopadas por ONG e CPF único por organização | #18 | AFK |
| #37 | Acesso a fotos e PDFs decidido pela organização do próprio arquivo | #34 | AFK |
| #38 | Alerta de risco da pessoa calculado só com ocorrências da ONG ativa | #36 | AFK |

### Lane 4 — ocorrências e adoções

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #39 | Ocorrências escopadas por ONG, sem informar organização no registro | #18 | AFK |
| #40 | Retificação de ocorrência gera nova ocorrência na mesma ONG | #39 | AFK |
| #41 | Adoção conduzida apenas com animais e pessoas da ONG | #39, #36 | AFK |
| #42 | Acompanhamento pós-adoção agendado respeitando a ONG de origem | #41 | AFK |
| #43 | Trilha de auditoria por ONG, com índice por data composto | #18 | AFK |

### Lane 5 — campo: portal, triagem, resgates, castração

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #44 | Portal público em /o/{slug}/denuncia resolvendo a ONG pelo slug | #18 | AFK |
| #45 | Marca da ONG no portal público | #44, #31 | AFK |
| #46 | Slug inválido ou ONG suspensa exibem erro, nunca o formulário | #44, #29 | AFK |
| #47 | Triagem apenas das denúncias do link da própria ONG | #44 | AFK |
| #48 | Resgates escopados e alerta de gravidade alta só para membros da ONG | #18, #25 | AFK |
| #49 | Fila de castração por ONG | #18 | AFK |
| #50 | Notificações escopadas pela ONG ativa | #18 | AFK |

### Lane 6 — clínica e configuração

| Issue | Título | Bloqueada por | Tipo |
|---|---|---|---|
| #51 | Atendimentos e prontuários registrados na ONG em que o veterinário opera | #18 | AFK |
| #52 | Catálogos de serviços e insumos por ONG | #18 | AFK |
| #53 | Bairros por ONG, começando vazios | #18 | AFK |
| #54 | Tipos de ocorrência por ONG, editáveis sem afetar outras organizações | #18 | AFK |
| #55 | Modelos de permissão editáveis por ONG | #18 | AFK |
| #56 | Dados institucionais da ONG em comprovantes e documentos | #26 | AFK |
| #57 | Busca global escopada, sem revelar dado de terceiros | #18 | AFK |
| #58 | Relatórios e exportações CSV consolidando só a ONG ativa | #18 | AFK |
| #59 | Calendário por ONG | #18 | AFK |

---

## Caminho crítico

```
#8 → #13 → #14 → #15 → #16 → #18 → (as seis lanes)
```

Seis issues separam o primeiro dia do momento em que seis pessoas conseguem
trabalhar ao mesmo tempo. Enquanto essa cadeia corre, o que está disponível é
**#9, #10, #11 e #12** — as únicas issues que não dependem da fundação.

Depois de #16, **#17** abre em paralelo a #18. Depois de #18, cada lane parte por
conta própria, e o único acoplamento que sobra entre lanes é pontual: #28 e #33
esperam a lane 1, #45 e #46 esperam a lane 2, #41 espera pessoas (#36), e #48
espera a preferência de alerta no vínculo (#25).

## Risco que este corte assume

O modo de falha desta etapa continua sendo **"funciona e vaza"**, e o corte fino
aumenta a superfície: 48 fatias implementadas em paralelo por pessoas diferentes
são 48 chances de alguém esquecer uma asserção de isolamento.

A defesa está em #16 e #18, e é estrutural: a regra de ESLint impede o import
direto de `query`/`mutation`, e o contrato de isolamento é alimentado por uma
tabela de funções, não por asserções copiadas. Se essas duas issues saírem fracas,
o corte fino vira um problema em vez de uma vantagem.
