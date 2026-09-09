# Log de decisões — atribuição das issues e a quarta forma do isolamento

**Data:** 09/09/2026 · **Método:** sessão de `/grill-with-docs`
**Motivo:** fechar quem fica com qual issue na primeira semana, com os dois
integrantes que faltavam definidos.
**Fonte:** o corte em issues de [02/09](./2026-09-02-corte-do-prd-em-issues.md)
(D13–D19), o log de [01/09](./2026-09-01-grill-multi-tenant.md) (D01–D12) e o
[ADR 0001](../adr/0001-isolamento-multi-tenant-no-convex.md).
**Resultado:** oito decisões (D20–D27), uma issue nova (#60), a #8 com escopo
reescrito e uma quarta forma no contrato de isolamento.

Continuação da numeração dos logs anteriores. A divisão nominal do trabalho vive
**fora do repositório**, em `docs-externos/` — aqui ficam só as decisões.

---

## D20 — A equipe são seis, e a autoria do git diz quem é quem

**Decisão.** Código: **Pietro**, **Maria**, **GBotelhoS**. Documentação:
**Tauani**, **Milena**, **Izabel**. Não há mais integrante indefinido.

**Por quê.** A divisão da primeira semana é 3 no código e 3 na documentação, e
faltavam dois nomes. A autoria dos commits fechou a lista sem precisar perguntar.

**Como se descobriu.** `git log --all --format='%an'` sobre as branches de
documentação. Cada branch tem um autor e um artefato, e os seis autores são
exatamente os seis integrantes.

## D21 — Afinidade se mede pela autoria, não pela memória

**Decisão.** A lane de cada pessoa parte do artefato de RP IV que **ela**
escreveu:

| Pessoa | Artefato | Arquivo |
|---|---|---|
| Tauani | Diagrama de casos de uso | `docs/documentacao-casos-de-uso.md` |
| Milena | Os cinco diagramas de classes | `docs/documentacao-diagrama-de-classes.md` |
| Izabel | Diagramas de sequência (UC01–UC07) | `docs/diagrama-sequencia.md` |
| GBotelhoS | Diagramas de componentes e pacotes | `docs/documentacao-diagramas-de-componentes-e-pacotes.md` |
| Pietro | Requisitos/MoSCoW, arquitetura, logs e ADR | `docs/requisitos-priorizacao.md`, `docs/arquitetura-multi-tenant.md` |

**Por quê.** A primeira versão da divisão atribuiu as lanes por afinidade
**lembrada**, e errou em três das seis pessoas — os diagramas de classes tinham
sido dados a quem fez os casos de uso, e o MoSCoW a quem não o escreveu. Autoria é
verificável; memória não.

## D22 — Cada issue de documentação do repositório vai para quem escreveu o arquivo

**Decisão.** Tauani: **#9** e **#11**. Milena: **#10**. Izabel: **#12** e a nova
**#60**.

**Por quê.** #10 é HITL e são cinco diagramas — quem a leva não leva mais nada.
#12 (arquitetura) ficou com a Izabel por afinidade de conteúdo, não de autoria:
arquitetura e diagrama de sequência descrevem os mesmos fluxos, e ela mexe nos
dois na mesma semana.

**Alternativa recusada:** #11 e #12 ficarem comigo, que escrevi os dois arquivos.
Recusada porque estou no caminho crítico (#8 → #18) na mesma semana, e issue `P3`
na fila da pessoa que é gargalo é a issue que não sai.

## D23 — Os diagramas de sequência não tinham issue, e precisam de uma (#60)

**Decisão.** Nova issue **#60 — Atualizar os diagramas de sequência para o
multi-tenant**. `HITL`, `P3`, bloqueada por #8. Uma issue para o documento
inteiro, não uma por fluxo.

**Por quê.** O corte de 02/09 gerou issue para casos de uso (#9), diagramas de
classes (#10), MoSCoW (#11) e arquitetura (#12) — e **esqueceu a sequência**.
Não é artefato neutro ao multi-tenant; quatro dos sete fluxos mudam de desenho:

- **UC01 (registrar ocorrência):** a ONG deixa de ser informada no registro e passa
  a vir da sessão (#39 + #17). O ator perde uma escolha, e a mensagem muda.
- **UC02 (denúncia pública):** a entrada passa a ser `/o/{slug}/denuncia` com a ONG
  resolvida pelo slug (#44), e ganha um fluxo alternativo de erro (#46).
- **UC03 (adoção):** restrita a animais e pessoas da própria ONG (#41).
- **UC07 (microchip):** busca escopada (#35), e o ramo "não encontrado" passa a
  carregar a regra da D26.

**Uma issue e não quatro** porque é um arquivo só: quatro PRs no mesmo documento
são quatro conflitos.

## D24 — A #8 já está quase feita, e o escopo dela foi reescrito

**Decisão.** A #8 continua sendo a raiz `P0` do grafo, mas o corpo dela passa a
descrever o que **de fato** falta: mesclar os 4 commits pendentes da branch da
Tauani, resolver o conflito em `documentacao-casos-de-uso.md` e apagar as cinco
branches obsoletas.

**Por quê.** O corpo original — "mesclar as cinco branches e trazer a arquitetura
de `main`" — descrevia um estado que o repositório já passou:

- `origin/main` está **0 commits à frente** de `origin/develop`: a arquitetura já
  está em `develop`.
- Cinco das seis branches de documentação estão **0 commits à frente** de
  `develop`; o conteúdo delas foi consolidado e renomeado para o padrão
  `assets/diagrama-*`.
- Só `docs/diagrama-casos-de-uso-tauani` tem 4 commits pendentes: a renomeação de
  `diagrama-de-casos-de-uso-sistemaONG.png` para `-sistema.png` e a correção do
  ator principal.

**Consequência boa.** O plano dizia "#8 é o gargalo do gargalo — se travar, trava
tudo, porque depende de PR de outras pessoas". Isso deixa de valer: é meia hora de
trabalho de uma pessoa, e a **#13 pode começar no primeiro dia**.

**Cuidado que sobra.** A branch do GBotelhoS (`diagramas-componentes-pacotes`)
carrega os mesmos diagramas com outro nome de arquivo (`Diagrama de
Componentes.pdf`, `Explicacao_Diagramas.md`). Mesclá-la **de novo** duplicaria os
assets. Ela deve ser apagada, não mesclada — conferindo antes se
`Explicacao_Diagramas.md` tem texto que não entrou em
`docs/documentacao-diagramas-de-componentes-e-pacotes.md`.

## D25 — Izabel e Milena trocaram de lane

**Decisão.** **Izabel:** ocorrências, adoções, auditoria e calendário (#39, #40,
#41, #42, #43, #56, #59). **Milena:** campo — portal, triagem, resgates e
castração (#44–#50).

**Por quê.** A troca casa cada uma com o que documentou:

- A #60 da Izabel corrige os sequências de **UC01 (ocorrência)** e **UC03
  (adoção)**; a **#39** e a **#41** são o código que muda esses dois fluxos. Ela
  corrige o diagrama e implementa a mudança que ele passa a descrever.
- Os diagramas de classes da Milena incluem, nominalmente,
  `diagrama-de-classes-denuncias-e-resgates` e
  `diagrama-de-classes-castracoes` — que é a lane de campo.

**Tensão declarada.** UC02, UC04 e UC05 — denúncia pública, resgate e castração —
também são sequências da Izabel. A afinidade dela cobre as duas lanes; o critério
de desempate foi o lado da Milena, cujos diagramas apontam só para campo.

## D26 — O contrato de isolamento tem quatro formas, não três

**Decisão.** As formas de asserção passam a ser **não lista, não abre, não altera
e não revela**. *Não revela*: a resposta para dado de outra ONG é
**indistinguível** da resposta para dado inexistente. A quarta forma entra no
helper de contrato da **#18** e nos critérios de **#35**, **#46** e **#57**.

**Por quê.** As três formas cobrem *entregar* o dado. Nenhuma cobre **revelar que
ele existe** — que é vazamento sem entrega:

- busca por microchip que responde diferente quando o animal está em outra ONG;
- erro de unicidade que denuncia a existência de um CPF alheio;
- contagem de resultado que não fecha com a lista devolvida.

O modo de falha desta etapa é *"funciona e vaza"* (D19), e essa é a variante que
passa por todos os testes das três formas.

**Terminologia, de passagem.** As três formas estavam escritas de dois jeitos: o
ADR 0001 e o log de 01/09 diziam *"não lê, não lista, não altera"*; o log de 02/09
e os critérios das issues, *"não lista, não abre, não altera"*. O canônico é o
segundo — *não abre* é preciso (é a tela de detalhe por id), *não lê* é vago. O
ADR foi alinhado.

## D27 — "Não revela" protege dado de domínio, não a existência do tenant

**Decisão.** A quarta forma vale para animal, pessoa, ocorrência, microchip e
resultado de busca. **Não** vale para a existência de uma ONG na plataforma. Na
**#46**, slug inexistente e ONG suspensa mostram erros **distintos**.

**Por quê.** O slug é público por desenho — é o link que a ONG distribui, e com
white label o portal dela é uma página pública com a marca dela. Não há segredo a
proteger. E há dano concreto no excesso de zelo: quem chega para denunciar
maus-tratos numa ONG suspensa e lê "este link não existe" conclui que errou o
endereço e **abandona a denúncia**. "Temporariamente indisponível" mantém a
denúncia viva.

**Onde isso pode dar errado.** Se algum dia existir ONG cuja simples presença na
plataforma seja sensível, esta decisão se inverte. Não é o caso hoje: a única ONG
real é a OPAA, e ela quer ser encontrada.

---

## O que mudou nos artefatos

| Artefato | Mudança |
|---|---|
| `docs/adr/0001-...md` | Quatro formas do contrato, com o limite da D27; terminologia canonizada |
| `../CONTEXT.md` *(fora do repo)* | Entrada nova: **não revelar** ≠ não entregar |
| Issue **#8** | Corpo reescrito para o escopo real (D24) |
| Issue **#60** | Criada (D23) |
| Issues **#18**, **#35**, **#46**, **#57** | Critério de aceitação com a quarta forma (D26, D27) |
| `docs-externos/` *(fora do repo)* | Plano, atribuição e ordem de implementação atualizados |

## Questões em aberto

- **Q01** (de 01/09) segue aberta: se um animal pode ser transferido entre ONGs.
- **Q02** *(nova, menor)*: `Explicacao_Diagramas.md`, na branch do GBotelhoS, tem
  conteúdo que não entrou em `documentacao-diagramas-de-componentes-e-pacotes.md`?
  Se tiver, entra na #8 antes de apagar a branch.
