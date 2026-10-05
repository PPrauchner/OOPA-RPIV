# Log de decisões — superfície da casca na marca da ONG

**Data:** 05/10/2026 · **Método:** triagem da issue #119 (`/triage`)
**Motivo:** a #119 deixou em aberto como a barra lateral e o card escuro da tela
inicial passam a acompanhar a marca da ONG. Numa demonstração com a Patas do
Pampa (marca azul), a casca continuou marrom ao lado dos botões azuis.
**Fonte:** a #31 e a #33 (marca da ONG), a #32 (rampa derivada do matiz) e a
#108 (achados da revisão do PR #106).
**Resultado:** cinco decisões (D28–D32), e a #119 sai da triagem como
`ready-for-agent`.

Continuação da numeração dos logs anteriores.

---

## D28 — A superfície da casca entra na marca

**Decisão.** `--sidebar`, `--sidebar-accent` e `--sidebar-border` passam a
seguir a marca da ONG. Isso inclui o card escuro da tela inicial, que usa
`bg-sidebar`. Ficam fora o papel quente (`--background`, `--card`), as cores de
dado (`--chart-*`, severidade) e os textos sobre a casca (`--sidebar-foreground`,
`--sidebar-accent-foreground`).

**Por quê.** O marrom da casca não é neutro: tem matiz de 50° a 55°, o mesmo do
caramelo. Numa ONG de marca azul ou verde, a tela mistura a cor da ONG com a da
OPAA, e a identidade fica pela metade. A exclusão anterior estava documentada em
`src/lib/brandTheme.ts` e `src/lib/brand-ramp.ts` (*"superfície … não entra"*).
Esta decisão a revê só para a casca. O papel quente e as cores de dado seguem
fora pelo mesmo motivo de antes: não são assunto de marca.

**O que muda.** Os JSDoc dos dois módulos de tema, que hoje dizem que a
superfície não entra.

## D29 — A superfície tem cor própria: `cor_superficie`

**Decisão.** `organization_settings` ganha um campo opcional `cor_superficie`
(`#rrggbb`, mesmo formato e validação de `cor_marca`). Na UI ele aparece como
"Cor da barra lateral", na seção "Marca". Dessa cor, o tema usa **só o matiz**.
A luminosidade e a croma continuam as do tema padrão.

**Por quê.** A issue oferecia duas saídas: derivar do matiz da marca, sem campo
novo, ou abrir uma segunda cor configurável. A escolha foi a segunda, porque dá
à ONG controle sobre a casca, independente do destaque. Entrar só o matiz segue a
mesma regra da cor de marca: a ONG não consegue configurar uma casca ilegível.

**Por que este nome.** `cor_superficie` fala do papel no tema, não do lugar. A
mesma cor pinta a barra lateral e o card escuro da tela inicial. O rótulo da UI
usa o lugar porque é assim que o coordenador enxerga.

**Alcance.** A área de domínio é uma só, `organization`: schema, `update`,
`get`/`brand` e a tela de dados da ONG. A página pública não tem casca e não
recebe o campo.

## D30 — Sem `cor_superficie`, a casca segue a cor de marca

**Decisão.** A ordem de resolução do matiz da superfície é:

1. `cor_superficie`, se preenchida;
2. senão, o matiz de `cor_marca`, se houver um matiz útil;
3. senão, o marrom do tema padrão.

**Por quê.** Com isso, o caso que motivou a issue se resolve sem a ONG preencher
nada: a Patas do Pampa tem marca azul e passa a ter casca azul. O campo novo
serve para quem quer uma casca diferente do destaque.

## D31 — `cor_superficie` sem matiz vira superfície neutra

**Decisão.** Se `cor_superficie` for cinza, preto ou branco, a casca fica
**neutra**: croma 0, com a luminosidade do tema padrão. Ela não cai no fallback
da D30.

**Por quê.** Uma casca neutra, com só o destaque colorido, é um desejo
legítimo, e este campo é o único jeito de pedi-la. A regra é diferente da de
`cor_marca`, em que cinza devolve o tema padrão, e a diferença é proposital: um
destaque cinza não destaca, mas uma superfície cinza funciona.

## D32 — Contraste igual ou maior que o do tema padrão, ajustando a luminosidade

**Decisão.** Cada token de superfície parte da luminosidade e da croma do padrão
com o matiz novo. Se algum par que aparece sobre ele perder contraste, a
superfície **escurece** em passos de 0,001 de luminosidade até o contraste voltar
a ser igual ou maior que o do padrão. Os pares verificados são:

- `--sidebar-foreground` sobre `--sidebar`;
- `--sidebar-primary` sobre `--sidebar`, considerando que os dois vêm de matizes
  diferentes;
- `--sidebar-accent-foreground` sobre `--sidebar-accent`.

`--sidebar-border` não carrega texto: troca o matiz e não entra no ajuste.

**Por quê.** Trocar só o matiz não preserva o contraste, porque a mesma
luminosidade OKLCH rende luminância WCAG diferente em cada matiz. A medição nos
360 matizes deu:

| Par | Padrão | Pior matiz |
|---|---|---|
| texto sobre `--sidebar` | 10,39 | 10,20 |
| texto sobre `--sidebar-accent` | 10,97 | 10,72 |

A queda fica sempre acima de 7:1, mas o critério da issue diz "no patamar
atual". Em vez de aceitar uma tolerância arbitrária, o tema escurece a casca.
Escurecer só aumenta o contraste com tudo que é claro sobre ela, então uma
direção só resolve os três pares. É a mesma ideia da rampa da #32.

**Fora do escopo.** O tema escuro: os overrides são inline no `<html>` e
carregam valores do tema claro. É o item 3 da #108, e já vale hoje para o
`--primary`.
