# ADR 0002 — Evento da conta não entra na trilha de auditoria da ONG

**Data:** 28/09/2026
**Status:** aceita
**Contexto da decisão:** issue #76, achada na revisão do PR #75

---

## Contexto

A trilha de auditoria (`audit_logs`) é por ONG: `organization_id` é obrigatório
e o índice `by_organization_and_created_at` começa por ele. Cada coordenador lê
a trilha da própria organização.

Alguns eventos, porém, não acontecem dentro de ONG nenhuma. Eles são da
**conta**, que é global (`users` fica fora do `organization_id`). O primeiro caso
concreto é a redefinição de senha: o token de reset carrega só `user_id` e
`email`, e nada no evento aponta para uma organização.

Até aqui, `auditPasswordReset` resolvia a ONG do log pela ONG ativa da conta.
Desde a #24 essa ONG é a escolhida no seletor, então o registro caía onde a
pessoa estivesse apontando no momento. Trocar de ONG no seletor mudava o destino
do próximo log. Esse destino é dirigível pelo usuário e não descreve nada de
verdadeiro sobre o evento.

## Decisão

**Evento da conta, sem ONG em escopo, não é registrado na trilha de auditoria de
ONG.**

A trilha da ONG guarda ações praticadas **dentro** dela. Um evento que não
pertence a organização nenhuma fica fora dessa trilha, em vez de ser atribuído a
uma ONG escolhida por conveniência.

Aplicação imediata: `resetPasswordWithToken` deixa de gravar auditoria.
`auditPasswordReset` e `resolveDefaultMembership` (que ficou sem chamador) foram
removidas.

A regra vale para os próximos eventos da mesma natureza, como convite recusado e
desativação da conta inteira. Quando um evento **tem** uma ONG verdadeira em
escopo, ela é usada, como no aceite de convite, que grava na ONG do convite (#75).

## Alternativas consideradas

**Trilha de conta separada da trilha de ONG.** Uma tabela nova, sem
`organization_id`, para eventos da conta. Resolveria a classe inteira de uma vez
e daria registro a um evento de segurança. Ficou para depois porque é uma
funcionalidade nova, e não a correção de um bug: exige schema novo, decidir quem
pode ler a trilha (o console da plataforma, da #26, é o candidato natural) e a
tela correspondente. Nenhum requisito desta etapa pede isso, e LGPD (RNF07) segue
fora de escopo. Esta decisão **não fecha a porta**: adotar a trilha de conta
depois só acrescenta a tabela, sem desfazer nada daqui. A proposta fica para
uma issue separada.

**Registrar em todas as ONGs da conta.** Descartada. Se o evento não pertence a
nenhuma organização, duplicá-lo em N organizações não o torna verdadeiro em
nenhuma delas. Só multiplica o registro errado e infla a trilha de cada
coordenador.

**Tornar `audit_logs.organization_id` opcional.** Descartada. Afrouxaria o
contrato de isolamento para a tabela inteira para acomodar um caso que não
pertence a ela.

## Consequências

- A redefinição de senha deixa de ter registro de auditoria. Hoje isso já era
  verdade na prática para quem não tinha vínculo efetivo, e para quem tinha o
  registro caía numa ONG arbitrária.
- O critério "toda ação registrada carrega a organização em que ocorreu", da
  trilha por ONG (#43), passa a valer sem exceção: o que não tem organização não
  é registrado ali.
- Um teste em `convex/users.test.ts` trava a regra: com o seletor apontando para
  uma ONG sem relação com o evento, redefinir a senha não grava log em nenhuma.

## Referências

- Issue #76: redefinição de senha grava auditoria na ONG que o seletor apontar
- PR #75: seletor de ONG ativa (corrigiu o caso irmão, `auditInviteAccepted`)
- Issue #43: trilha de auditoria por ONG
- [ADR 0001](0001-isolamento-multi-tenant-no-convex.md): isolamento entre ONGs
