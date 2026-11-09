# Grill — dados de demonstração do multi-tenant

Início: 2026-10-19 11:28

Objetivo: popular o sistema com dados mockados para a apresentação, com contas
interligadas que deixem visíveis os requisitos de multi-tenant (RF33–RF41).

## P1 — Deployment

**P:** Em qual deployment os dados da demo moram?
**R:** No deployment de dev (o mesmo do `.env.local`), com ONGs de slug `demo-*` e um reset que só apaga o que é `demo-*`, no molde do `e2eSeed`.

## P2 — ONGs da demo

**P:** Quantas ONGs a demo tem, e em que estado cada uma?
**R:** Três. `demo-bage` (Patas de Bagé, ativa, populada), `demo-pelotas` (Amigos de Pelotas, ativa, populada, outra marca) e `demo-riogrande` (Focinhos de Rio Grande, suspensa, com alguns dados). Nenhuma recém-provisionada na semente: a quarta ONG é criada ao vivo pelo administrador da plataforma (RF33/RF37/RF38).

## P3/P4 — Contas e a "conta que vê tudo"

**P:** Quais contas a demo cria? (Pedido do usuário: uma conta que enxergue tudo de todos, vinculada a mais de uma ONG.)
**R:** Uma conta que vê as ONGs ao mesmo tempo contraria D03 e o "não revelar", então foi descartada. No lugar: uma **conta do apresentador** com vínculo em várias ONGs, opção (b), com Administrador ONG em Bagé e Rio Grande e Leitura Restrita em Pelotas, para mostrar o seletor (RF40) e a permissão que muda com a ONG. O administrador da plataforma é uma conta separada, aberta numa janela anônima durante toda a apresentação. As outras contas viram figurantes que populam as telas de equipe (a veterinária e o agente da prefeitura vinculados a mais de uma ONG). O usuário pediu mais ONGs, se possível.

> **Revisto na implementação (PR #129):** em Pelotas o apresentador entra como
> **Gestão sem Animais** (perfil só da demo: Administrador ONG com Animais em
> leitura), e não como Leitura Restrita. A Leitura Restrita nega Equipe, Bairros
> e Modelos de permissão, que os atos 2.4, 4.1 e 4.3 do roteiro usam; o novo
> perfil mantém o "botão de cadastrar some" do ato 3. A veterinária segue com
> Leitura Restrita em Pelotas.

## P5 — ONGs a mais

**P:** Quais ONGs a mais, além das três?
**R:** Mais duas, totalizando cinco na semente (mais a sexta criada ao vivo). `demo-santamaria` (SOS Bichos Santa Maria): ativa, populada, marca própria, **sem** vínculo do apresentador, alimentada pelo portal público de denúncia, e com uma pessoa de mesmo CPF que uma de Bagé. `demo-cangucu` (Lar Animal Canguçu): ativa, com vínculo do apresentador **pendente**, por isso fora do seletor.

## P6 — Volume de dados

**P:** Quanto dado cada ONG leva, e de quê?
**R:** Bagé e Pelotas completas e distintas entre si: 5 bairros reais, ~5 serviços e ~5 insumos com preços diferentes, ~10 animais cobrindo os 6 status, ~6 pessoas (uma com alerta vermelho e uma com amarelo), ~12 ocorrências (adoção, devolução, legal, retificação), denúncias, resgates e castrações em todos os status, 3 atendimentos, 2 prontuários e 2 acompanhamentos. Santa Maria com metade disso. Rio Grande e Canguçu com o mínimo. Sem fotos. Datas relativas ao momento do seed.

## P7 — Mecanismo

**P:** Como o seed é construído e disparado?
**R:** Módulo `convex/demoSeed.ts`, todo `internal*`, travado por `DEMO_SEED_ENABLED=true` no deployment. Entrada `npx convex run demoSeed:reset '{"password": "..."}'`, idempotente, recriando só o `demo-*`. O `PURGES` sai do `e2eSeed.ts` para `convex/lib/` e serve aos dois. Dados determinísticos em constantes. Teste das ONGs, dos vínculos, do admin sem vínculo e do isolamento. Uma issue só, em dois commits: extração do `PURGES`, depois o `demoSeed` com o teste.

## P8 — Roteiro e issue

**P:** Escrever o roteiro da apresentação e abrir a issue?
**R:** Sim, os dois. Ficaram os padrões: Bagé em caramelo/laranja, Pelotas em verde, Santa Maria em azul; CNPJs fictícios únicos; contas `apresentador@demo.oopa` e `plataforma@demo.oopa` (nova); log de auditoria das ações do seed gravado.

## Saída

- Issue: https://github.com/PPrauchner/OOPA-RPIV/issues/128
- Roteiro: `docs/roteiro-apresentacao-multi-tenant.md`
