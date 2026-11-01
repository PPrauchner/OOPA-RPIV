# Roteiro da apresentação — multi-tenant

Sequência de demonstração dos requisitos de multi-tenant (RF33–RF41) sobre os
dados de demonstração (`convex/demoSeed.ts`). Cada passo diz em qual janela
acontece e qual requisito prova. Para os porquês dos dados, ver
[`grills_logs/dados-demo-multi-tenant.md`](./grills_logs/dados-demo-multi-tenant.md).

---

## Antes de apresentar

1. Com `DEMO_SEED_ENABLED=true` no deployment de dev, recriar a demo limpa:

   ```bash
   npx convex run demoSeed:reset '{"password": "<senha da demo>"}'
   ```

   O reset apaga e recria só as ONGs `demo-*` e as contas `@demo.oopa`. Rodar
   minutos antes garante que nada do ensaio sobra.
2. Subir o sistema: `npm run dev:convex` e `npm run dev`.
3. Abrir **duas janelas** do navegador, lado a lado, e não trocar mais de login:

   | Janela | Conta | Papel na demo |
   |---|---|---|
   | **Plataforma** (anônima) | `plataforma@demo.oopa` | administrador da plataforma: sem vínculo com nenhuma ONG |
   | **Apresentador** (normal) | `apresentador@demo.oopa` | vínculo em várias ONGs, com permissões diferentes em cada |

4. Para o passo do convite (RF38), ter à mão um e-mail que você consiga abrir
   na hora. O convite sai pelo Resend; se o envio não estiver configurado no
   deployment, mostre o convite criado e o status no console, sem aceitar.

## O elenco

| ONG | Slug | Estado | Vínculo do apresentador |
|---|---|---|---|
| Patas de Bagé | `demo-bage` | ativa, marca caramelo | Administrador ONG |
| Amigos de Pelotas | `demo-pelotas` | ativa, marca verde | Gestão sem Animais (gestão da ONG, Animais só em leitura) |
| Focinhos de Rio Grande | `demo-riogrande` | **suspensa** | Administrador ONG |
| SOS Bichos Santa Maria | `demo-santamaria` | ativa, marca azul | **nenhum** |
| Lar Animal Canguçu | `demo-cangucu` | ativa | **pendente** (convite não aceito) |

Figurantes, que só aparecem nas telas de equipe: a veterinária (Bagé e Pelotas,
com permissões diferentes), o agente da prefeitura (Bagé e Pelotas, mesmo
modelo) e os coordenadores de cada ONG.

---

## Ato 1 — Uma conta, várias ONGs (RF40)

**Janela: Apresentador.**

1. Entrar. O sistema abre direto numa ONG, sem perguntar.
2. Abrir o seletor **Organização ativa**: aparecem só **Bagé** e **Pelotas**.
   - Rio Grande não aparece: a ONG está suspensa, então o vínculo não conta.
   - Canguçu não aparece: o vínculo está pendente.
   - Santa Maria não aparece: não há vínculo.
3. Trocar para Pelotas **sem sair da conta**. A marca, os animais e os bairros
   mudam de uma vez, e nada de Bagé fica na tela (o cache da ONG anterior foi
   invalidado).

## Ato 2 — Isolamento e "não revelar"

**Janela: Apresentador.**

1. Em Bagé, abrir um animal e anotar o microchip.
2. Trocar para Pelotas e buscar esse microchip em **Identificar**: *não
   encontrado*. Não aparece "pertence a outra ONG", e sim o mesmo resultado de
   um microchip que não existe.
3. Em Bagé, buscar uma pessoa pelo CPF (a pessoa marcada no seed). Aparece **um**
   cadastro, o de Bagé. Santa Maria tem uma pessoa com o mesmo CPF, e ela não
   aparece: são dois cadastros independentes.
4. Abrir **Equipe** em Bagé e depois em Pelotas: a veterinária e o agente da
   prefeitura aparecem nas duas, porque a conta é a mesma e os vínculos são dois.

## Ato 3 — A permissão é do vínculo, não da conta

**Janela: Apresentador.**

1. Em Bagé (Administrador ONG): cadastrar um animal. Funciona.
2. Trocar para Pelotas (Gestão sem Animais): a lista de animais aparece, mas o
   botão de cadastrar some. A conta é a mesma; mudou o vínculo.
3. Ponto para falar: esconder o botão é conveniência. A recusa de verdade está
   no backend (RNF02), coberta pelos testes `*.isolation.test.ts`.

## Ato 4 — Catálogos e marca de cada ONG (RF35, RF36, RF41)

**Janela: Apresentador, em Bagé.**

1. **Configurações → Bairros**: os bairros de Bagé. Trocar para Pelotas e
   comparar: são outros (RF36).
2. **Configurações → Dados da ONG**: mudar a cor da marca de Bagé. A interface
   recolore na hora, com a rampa derivada do matiz (RF35).
3. **Configurações → Modelos de permissão**: editar um modelo em Bagé e mostrar
   que o modelo de mesmo nome em Pelotas continua igual (RF41).

## Ato 5 — O portal público de cada ONG (RF35 no portal)

**Qualquer janela, sem login: abrir numa aba nova.**

1. Abrir `/o/demo-santamaria/denuncia`: o formulário com a marca azul de Santa
   Maria. Registrar uma denúncia.
2. Ponto para falar: o apresentador não tem vínculo com Santa Maria, então essa
   denúncia não aparece para ele em lugar nenhum. É o slug da rota que decide a
   que ONG ela pertence.
3. Abrir `/o/demo-riogrande/denuncia`: sem formulário, porque a ONG está
   suspensa (RF34).

## Ato 6 — O console da plataforma (RF33, RF34, RF37, RF38)

**Janela: Plataforma.**

1. Abrir **Organizações**: as cinco ONGs `demo-*` e o estado de cada uma. O
   console mostra ONGs, nunca animais nem pessoas: o administrador da
   plataforma não enxerga dado de domínio (D03).
2. **Reativar Rio Grande** (RF34). Voltar à janela do **apresentador** e abrir o
   seletor: Rio Grande apareceu, com os dados preservados. O portal
   `/o/demo-riogrande/denuncia` volta a mostrar o formulário.
3. **Nova Organização** (RF33): criar a sexta ONG ao vivo, com nome, slug,
   cidade e CNPJ. Tentar repetir um slug ou CNPJ existente para mostrar a
   recusa.
4. **Convidar o primeiro coordenador** dessa ONG (RF38), com o e-mail que você
   tem à mão, e mostrar o reenvio.
5. Ao aceitar o convite, a ONG nova já tem **tipos de ocorrência** e **modelos
   de permissão** copiados da semente da plataforma, e **nenhum bairro**,
   porque bairro depende da cidade (RF37).

---

## Mapa: requisito → onde aparece

| Requisito | Ato |
|---|---|
| RF33 — cadastro de ONG pela plataforma | 6.3 |
| RF34 — suspensão e reativação | 1.2, 5.3, 6.2 |
| RF35 — marca por ONG | 1.3, 4.2, 5.1 |
| RF36 — bairros e tipos próprios | 4.1 |
| RF37 — provisionamento automático | 6.5 |
| RF38 — convite do primeiro coordenador | 6.4 |
| RF40 — seleção e troca da ONG ativa | 1, 6.2 |
| RF41 — modelos de permissão por ONG | 4.3 |
| "Não revelar" (`CONTEXT.md`) | 2, 5.2 |
