# ADR 0004 — Agregados pequenos, coordenados pela aplicação na transação do Convex

**Data:** 22/11/2026
**Status:** aceita
**Contexto da decisão:** grill `ddd-cadeia-e-orm` (P3), a partir da demanda do professor por DDD

---

## Contexto

A regra clássica de agregados no DDD (Vernon, *Effective Aggregate Design*) é
**um agregado por transação**: o que cruza agregados se propaga por evento de
domínio, com consistência eventual.

No OOPA, operações centrais alteram vários agregados de uma vez. Registrar uma
adoção grava a ocorrência, encerra e abre a guarda, muda a situação do animal e
cria o primeiro acompanhamento. Hoje isso é atômico: a mutation do Convex é uma
transação, e ou tudo acontece ou nada acontece.

## Decisão

**Os agregados são pequenos, se referenciam só por ID e têm um repository por
raiz. Uma mutation (a camada de Aplicação, o «controller») pode alterar mais de
um agregado, coordenando-os dentro da mesma transação do Convex.**

Desvio consciente da regra de Vernon. As outras regras de agregado continuam
valendo: invariante só dentro do agregado, nenhuma referência a objeto de outro
agregado, alteração só pela raiz.

## Opções consideradas

- **Um agregado por transação, com eventos de domínio.** Recusada: domain events
  estão fora do escopo e a mudança abriria uma janela de inconsistência visível
  (ocorrência de adoção registrada com o animal ainda `na_ong`), o que viola a
  refatoração de comportamento preservado.
- **Agregados grandes para caber numa transação** (por exemplo, `Dog` contendo
  ocorrências e acompanhamentos). Recusada: carregar um animal arrastaria tudo,
  que é o antipadrão que a própria regra quer evitar.

## Consequências

- A atomicidade vem do Convex, não do desenho dos agregados. Se um dia uma
  operação precisar sair da mutation (action, scheduler), ela perde essa
  garantia e precisa de evento ou compensação.
- Regra que envolve dois agregados e não pertence a nenhum vira **Domain
  Service** puro (por exemplo, o efeito da ocorrência no animal).
