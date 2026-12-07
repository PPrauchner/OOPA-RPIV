---
title: "OOPA — Documentação do Sistema"
subtitle: "RP IV · Marco 1: documentação e transformação multi-tenant"
author: "Pietro, Maria, GBotelhoS, Tauani, Milena e Izabel"
date: "Dezembro de 2026"
lang: pt-BR
---

# 1. Introdução

## 1.1 Contexto

O **OOPA** é o sistema de gestão da ONG de proteção animal **OPAA**. Ele cobre a rotina da ONG: animais, pessoas, ocorrências, adoções, resgates,
castração, atendimentos veterinários, denúncias públicas e equipe. Foi construído
mobile-first, porque boa parte do uso acontece em campo, sob sol, pelo voluntário
com o celular na mão.

O sistema original foi desenhado para **uma ONG em uma cidade**. A documentação de
arquitetura dele dizia, de forma explícita: *"Uma ONG e uma cidade; não desenhar
multi-tenant até existir requisito real"*.

## 1.2 Objetivo do trabalho de RP IV

O trabalho de RP IV parte do sistema em produção e cria esse requisito real: o
OOPA passa a atender **várias ONGs na mesma plataforma**, cada uma com seus
dados, sua equipe, sua marca e seu portal público de denúncia, **sem que uma ONG
consiga listar, abrir, alterar ou sequer descobrir a existência de um dado de
outra**.

O trabalho tem duas etapas:

1. **Documentação** — casos de uso, requisitos priorizados por MoSCoW, diagramas
   de classes, de sequência, de componentes e de pacotes, e a proposta de
   arquitetura multi-tenant.
2. **Código** — cópia do sistema para o repositório da disciplina (issue #13) e
   implementação do multi-tenant, guiada pelo PRD #6 e cortada em issues
   verticais por domínio.

## 1.3 Escopo deste documento (Marco 1)

Este documento consolida **toda a documentação do Marco 1**. Não há milestone
nem rótulo "marco 1" no repositório, então o critério adotado foi:

> Marco 1 é todo o trabalho anterior ao PRD #130 (refatoração orientada a objetos,
> 02/11/2026) e sem o rótulo `marco-2`: os documentos de RP IV em
> `OOPA-RPIV/docs/` e `OOPA-RPIV/assets/`, as ADRs 0001 e 0002, os logs de
> decisão D01–D32 e a implementação do multi-tenant (issues e PRs #1–#129, de
> 30/08 a 19/10/2026; issues e PRs dividem a mesma numeração).

Retrato do repositório: `PPrauchner/OOPA-RPIV`, branch `develop`, commit
`f943fc8` (23/11/2026).

**Ficam fora**, por serem do Marco 2: as ADRs 0004 e 0005, a seção 7 do
documento de diagrama de classes, a seção 3 do documento de componentes e
pacotes (arquitetura em quatro camadas), `convex/domain/` e as issues #130 em
diante.

**Fora do escopo do produto nesta fase:** adequação à LGPD (RNF07, *Won't*),
anti-spam no portal (RNF08, *Could*) e transferência de animal entre ONGs (Q01,
em aberto).

**Como ler:** os capítulos 4 a 10 reproduzem fielmente o texto dos autores de
cada artefato, exceto a seção 10.3. Os capítulos 1 a 3, a seção 10.3 e os
capítulos 11 a 13 são síntese. As divergências entre os
documentos não foram corrigidas no texto original: estão listadas no capítulo 12.

# 2. Equipe e autoria

A equipe tem seis integrantes. Na primeira semana, três ficaram no código e três
na documentação (decisão D20). Depois, Izabel e Milena também assumiram lanes de
código (D25). Cada artefato de documentação pertence a quem o escreveu, conforme
a autoria registrada no git (D21).

| Integrante | Frente | Artefato de RP IV |
|---|---|---|
| Pietro | Código e documentação | Requisitos e MoSCoW, arquitetura multi-tenant, logs de decisão, ADR 0001 |
| Maria | Código e documentação | Implementação multi-tenant, ADR 0002 |
| GBotelhoS | Código e documentação | Diagramas de componentes e de pacotes |
| Tauani | Documentação | Casos de uso e diagrama de casos de uso |
| Milena | Documentação e código | Diagrama de classes; lane de campo: portal, triagem, resgates e castração (#44–#50) |
| Izabel | Documentação e código | Diagramas de sequência (UC01–UC07); lane de ocorrências, adoções, auditoria e calendário (#39–#43, #56, #59) |

# 3. Visão geral do sistema

## 3.1 Produto e design

O OOPA atende dois perfis de uso bem diferentes: o **voluntário em campo**, no
celular, muitas vezes sob sol forte, e o **coordenador** no computador, cuidando
da triagem, da equipe e dos relatórios.

A direção visual se chama **"Caramelo"**: papel quente e o caramelo do vira-lata
como cor de referência. O tema claro é o padrão por causa do uso em campo, e o
modo escuro usa tons de café. As regras de design que valem como restrição:

- mobile-first de verdade, com alvos de toque de pelo menos 44 px;
- caixa dentro de caixa é proibido;
- só os tokens semânticos de `src/index.css` — nunca `#000`, `#fff` ou cores
  Tailwind cruas.

Com o multi-tenant, cada ONG tem **identidade própria** (white label): logo,
nome e cor de marca. A rampa de cores é derivada do matiz escolhido, e a
superfície da casca (barra lateral e card escuro) segue a marca da ONG
(decisões D05 e D28–D32).

## 3.2 Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Vite + React 19 + TypeScript (SPA), react-router 7, Tailwind CSS v4, shadcn/ui |
| Backend | **Convex** como camada única: banco de documentos, queries, mutations, actions, autenticação (`@convex-dev/auth`), crons e armazenamento de arquivos; `convex-helpers` para os builders e a RLS de aplicação |
| Integrações | Resend (convites e redefinição de senha), OCR.space (leitura do microchip pela câmera, sempre com confirmação manual dos 15 dígitos), leitura de XML da NF-e |
| Testes | Vitest, convex-test, Testing Library, Playwright |
| Qualidade | ESLint, Prettier e o portão `npm run quality` (lint + typecheck + testes + build), o mesmo do CI |

## 3.3 Áreas de domínio

O backend é organizado por área de domínio, cada uma um módulo de `convex/`
com seu schema, índices e testes:

- **Acesso e plataforma:** `auth`, `users`, `permissions`,
  `permissionTemplates`, `platform`, `organization`, `bootstrap`.
- **Cadastros:** `dogs`, `dogPhotos`, `people`, `bairros`, `occurrenceTypes`.
- **Operação:** `occurrences`, `adoptions`, `adoptionFollowups` (com cron
  diário), `publicReports`, `rescues`, `castration`.
- **Clínica:** `appointments`, `services`, `supplies`.
- **Transversais:** `notifications`, `audit`, `reports`, `exports`, `search`,
  `calendar`, `ocr`/`ocrRecognize`, `emails`, `storage`.

## 3.4 Papéis e permissões

No OOPA, papel não é cargo. O que decide o que cada pessoa pode fazer é o
**conjunto de permissões do vínculo** (`membership`) dela com uma ONG. A mesma
conta pode ter permissões diferentes em cada ONG onde atua.

- **13 módulos de interface:** animais, pessoas, ocorrências, adoções, equipe,
  configurações, sistema, denúncias públicas, resgates, castração, organização,
  atendimentos e relatórios.
- **4 níveis por módulo:** nenhum, leitura, escrita e gestão, mais permissões
  finas do catálogo (por exemplo, registrar ocorrência legal).
- **5 modelos de permissão semente**, copiados para cada ONG no provisionamento:
  Administrador ONG, Agente Prefeitura, Voluntário de Campo, Pet Shop Parceiro e
  Leitura Restrita.
- O **veterinário** é uma marca na conta. O **administrador da plataforma** também
  é uma marca na conta e não tem vínculo com nenhuma ONG: ele só provisiona,
  suspende e reativa ONGs e convida o primeiro coordenador de cada uma, sem
  acesso aos dados delas.

## 3.5 Modelo de dados

O schema tem **27 tabelas**:

- **Raiz do tenant:** `organizations` (nome, cidade, slug e CNPJ únicos,
  situação).
- **Vínculo:** `memberships` liga conta e ONG e guarda as permissões, o aceite do
  convite e a preferência de alertas de resgate.
- **Globais, sem `organization_id`:** `users`, `password_reset_tokens` e
  `ocr_logs` (decisão D11).
- **De domínio, todas com `organization_id` e índices compostos que começam por
  ele** (com duas exceções deliberadas, os índices globais
  `user_invites.by_token_hash` e `private_files.by_storage_id`): `user_invites`, `permission_templates`, `dogs`, `dog_photos`, `people`,
  `bairros`, `occurrence_types`, `occurrences`, `occurrence_photos`,
  `private_files`, `person_dog_history`, `notifications`, `audit_logs`,
  `public_reports`, `rescue_requests`, `castration_requests`,
  `organization_settings`, `services`, `supplies`, `service_appointments`,
  `medical_records` e `adoption_followups`.

Duas invariantes de domínio atravessam todo o sistema:

- **Ocorrência é imutável.** Não existe edição: uma correção é uma *retificação*,
  ou seja, uma nova ocorrência que aponta para a original.
- **A ONG vem da sessão, nunca do cliente.** Toda escrita usa a ONG ativa do
  usuário autenticado, e jobs agendados herdam a ONG do registro que os
  originou, nunca do ambiente de execução.

# 4. Requisitos e priorização MoSCoW

*Autor: Pietro. Fonte: `docs/requisitos-priorizacao.md`.*

## 4.1 Sobre este documento

Consolida os requisitos funcionais (RF) e não funcionais (RNF) do sistema OOPA,
com a priorização **MoSCoW** definida junto ao cliente e o **status real de
implementação**.

> **Atualização (2026-10-18):** os status abaixo foram reconciliados com o
> código integrado em `develop`. As entregas multi-tenant já concluídas incluem
> RF38, a rota pública `/o/:slug/denuncia`, o seletor de ONG, o isolamento por
> builders, catálogos e modelos de permissão por ONG e a personalização de
> marca. Os documentos de diagramas foram deliberadamente mantidos fora desta
> revisão.


**Origem dos requisitos:**

| Fonte | O que define |
|---|---|
| `docs/sistema/product-brief.md` | Escopo inicial levantado com a ONG |
| `docs/sistema/ajustes-cliente-modulos.md` | Lista formal de ajustes e módulos novos pedidos pelo cliente |
| `docs/sistema/implementation-backlog.md` | Fases 0–11 (núcleo, single-tenant), congeladas |
| `docs/sistema/implementation-backlog-v2.md` | Fases 12–27 (ajustes do cliente) |
| **RP4 — Parceria com a ONG OPAA** | Requisitos de transformação para multi-tenant (isolamento entre ONGs), priorização MoSCoW e status de implementação revisados |

---

## 4.2 Legendas

**Prioridade (MoSCoW)**

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Valor</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Significado</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 <strong>Must have</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Essencial. Sem ele o fluxo correspondente não funciona.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 <strong>Should have</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Importante, mas não bloqueia o fluxo essencial se atrasar.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 <strong>Could have</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Desejável. Entra se houver folga.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6DCE4;color:#2C3E50;font-weight:600;white-space:nowrap;">⬜ <strong>Won't have (agora)</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Fora do escopo desta fase, por decisão explícita do cliente.</td>
    </tr>
  </tbody>
</table>

**Status de implementação**

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Valor</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Significado</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ <strong>Concluído</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado, sem pendência conhecida.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 <strong>Em andamento</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado parcialmente; a lacuna concreta está descrita na coluna "O que já temos / falta".</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ <strong>Planejado</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Não implementado. Especificado e/ou com issue de acompanhamento aberta.</td>
    </tr>
  </tbody>
</table>

---

## 4.3 Requisitos funcionais

### 4.3.1 Acesso e permissões

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF01</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Autenticação por e-mail e senha, com recuperação de senha mediante link temporário. O sistema não deve permitir cadastro público de usuários.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado — sem pendência</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF02</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Convite de novos usuários por e-mail, com token de expiração, sempre associado a uma ONG. Se o e-mail ainda não possuir conta, o convidado cria a própria senha (nova conta + vínculo); se já possuir conta, é criado apenas um novo vínculo pendente com a ONG, sem alterar a senha existente. O convite pode reaproveitar um modelo de permissão para pré-preencher as permissões do vínculo, ainda ajustável antes de enviar. A resposta mostrada a quem convida é idêntica nos dois casos, para não revelar se aquele e-mail já tem conta na plataforma.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com convite e reenvio por e-mail, token com expiração, vínculo pendente por ONG, aceite de conta nova/existente e modelo de permissão por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF03</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Permissões granulares por módulo (nenhum / leitura / escrita / gestão), atribuídas ao vínculo do usuário com a ONG, e não à conta. A mesma pessoa pode ter permissões diferentes em cada ONG onde atua.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com permissões granulares armazenadas no vínculo com a ONG e aplicadas no backend.</td>
    </tr>
  </tbody>
</table>

### 4.3.2 Animais

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF04</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro e consultas de animais (espécie, porte, saúde, foto, status), escopados pela ONG ativa — nenhuma listagem, ficha ou edição alcança animal de outra ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com escopo da ONG ativa e validação de autorização no backend.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF05</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Identificação de animal por número de microchip e leitura do microchip. Busca e unicidade do número passam a valer dentro da ONG (não mais na plataforma inteira); "não encontrado" é indistinguível entre animal inexistente e animal cadastrado em outra ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com unicidade, índices e busca por ONG.</td>
    </tr>
  </tbody>
</table>

### 4.3.3 Pessoas

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF06</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro de pessoas com CPF/RG únicos por ONG (a mesma pessoa pode existir, sem conflito, em mais de uma ONG), endereço e bairro, e registro da data de cadastro no CadÚnico (se estiver no CadÚnico).</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com CPF/RG e demais dados pessoais isolados por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF07</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Alerta de tutor derivado do histórico de ocorrências, considerando apenas as ocorrências registradas na ONG ativa.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado considerando somente ocorrências da ONG ativa.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF08</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registrar papéis desempenhados pela pessoa (uma pessoa deve poder desempenhar simultaneamente diferentes papéis, como responsável por animal, denunciante ou solicitante de resgate ou castração).</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 Em andamento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro e badges de papéis já existem. Faltam a derivação automática dos papéis `denunciante`, `solicitante_resgate` e `solicitante_castracao` e a edição manual na tela.</td>
    </tr>
  </tbody>
</table>

### 4.3.4 Ocorrências e denúncias

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF09</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro de ocorrência com categoria, gravidade e fotos; a ONG é determinada pelo contexto da sessão, nunca informada manualmente no registro. O registro é imutável — uma correção nunca edita o existente, sempre gera uma nova ocorrência vinculada à original (retificação).</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado usando a ONG ativa resolvida do contexto de sessão.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF10</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Visão geral consolidada de todas as ocorrências da ONG ativa, com filtros.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado e isolado por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF11</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Portal público de denúncia por ONG, acessado por link com o identificador (slug) da ONG, sem necessidade de login. Slug inválido ou ONG suspensa exibem uma mensagem de erro e nunca o formulário; a raiz pública do sistema não lista as ONGs cadastradas na plataforma.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado na rota pública `/o/:slug/denuncia`, com resolução de slug e situação da ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF12</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Triagem de denúncias públicas (converter em ocorrência ou arquivar), restrita às denúncias recebidas pelo link da própria ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com restrição à ONG ativa e checagem no backend.</td>
    </tr>
  </tbody>
</table>


### 4.3.5 Adoções e devoluções

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF14</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Fluxo de adoção com avaliação do tutor e aviso de bairro, conduzido apenas com animais e pessoas cadastrados na própria ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com animais e pessoas pertencentes à ONG ativa.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF15</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Acompanhamento pós-adoção automático (aos 3 meses e depois a cada 6 meses); animal sem resposta 7 dias após o vencimento do lembrete gera automaticamente uma ocorrência de visita. O job assíncrono que dispara os lembretes herda a ONG do registro de adoção de origem, não do contexto do usuário logado.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado — acompanhamento aos 3 meses e depois a cada 6 meses, escalonamento automático de visita em 7 dias sem resposta e job assíncrono isolado por ONG de origem</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF16</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registrar devolução do animal.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado — sem pendência</td>
    </tr>
  </tbody>
</table>

### 4.3.6 Resgates

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF17</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro de solicitação de resgate com gravidade e descrição, escopado pela ONG ativa; após o atendimento, a própria ONG pode descrever o que aconteceu na solicitação.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com solicitações de resgate escopadas pela ONG ativa.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF18</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Alerta imediato para gravidade alta, in-app e opcional por usuário — a preferência de receber o alerta é definida por vínculo, podendo ser diferente em cada ONG em que a pessoa atua.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com preferência de alerta vinculada à ONG ativa.</td>
    </tr>
  </tbody>
</table>

### 4.3.7 Castração

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF19</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Fila de solicitações de castração por ONG (ordem de chegada, reordenável manualmente pela equipe).</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com fila e notificações no escopo da ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF20</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Criação de cadastro de animal ao concluir uma castração, sem exigir microchip nesse momento.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado — sem pendência</td>
    </tr>
  </tbody>
</table>

### 4.3.8 Atendimentos veterinários

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF21</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro de atendimento veterinário, com cálculo automático do valor total; fica associado à ONG em que o veterinário está atuando no momento (sua ONG ativa).</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado e isolado por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF22</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Leitura automática de XML de nota fiscal (número, valor, data de emissão), com os campos pré-preenchidos para confirmação do usuário.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado — sem pendência</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF23</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Prontuário médico por animal, com histórico cronológico, escopado pela ONG do animal.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado e isolado por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF24</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Emissão de comprovante de venda para impressão.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado — sem pendência</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF25</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Gerenciar catálogos de serviços e insumos próprios de cada ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com catálogos isolados por ONG.</td>
    </tr>
  </tbody>
</table>

### 4.3.9 Configurações, relatórios e navegação

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF26</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro dos dados institucionais da ONG (razão social, CNPJ, endereço, contato, logo), usados na geração de comprovantes e demais documentos.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com configurações da organização, uma por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF27</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Hub de relatórios operacionais com exportação em CSV, consolidando apenas os dados da ONG ativa — inclusive em números agregados, não só em listagens.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com consolidação dos dados da ONG ativa.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF28</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Busca global entre módulos, respeitando permissões e escopada à ONG ativa; nenhum resultado, contagem ou sugestão revela dado de outra ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com escopo e autorização por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF29</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Calendário consolidando lembretes, agendamentos e atendimentos da ONG ativa.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com escopo e autorização por ONG.</td>
    </tr>
  </tbody>
</table>

### 4.3.10 Equipe, notificações e auditoria

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF30</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Gestão de equipe da ONG, com desativação ou ativação do vínculo de um usuário e marcação de membros como veterinário (habilitando-os como responsável em atendimentos). Desativar o vínculo é sempre uma ação local de uma ONG (não afeta o vínculo do mesmo usuário com outra ONG, nem revela em que outras ONGs ele atua); desativar a conta em si é ação exclusiva do administrador da plataforma.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com desativação do vínculo na ONG, sem remover o acesso do usuário às demais organizações.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF31</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Notificações internas (in-app), escopadas pela ONG ativa — a lista muda ao trocar de organização.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com escopo e autorização por ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF32</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Log de auditoria com exportação em CSV, escopado por ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com escopo e autorização por ONG.</td>
    </tr>
  </tbody>
</table>

### 4.3.11 Plataforma e organizações (multi-tenant)

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF33</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro de novas ONGs pelo administrador da plataforma — uma conta sem vínculo com nenhuma ONG, que opera um console separado da aplicação de qualquer organização — com identificador público (slug) único e imutável e CNPJ único.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado no console da plataforma, com criação e provisionamento da ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF34</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Suspensão e reativação de ONGs pelo administrador da plataforma, preservando seus dados e bloqueando o acesso operacional e o recebimento de denúncias durante a suspensão.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado no console da plataforma, com suspensão e reativação da ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF35</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Personalização da marca de cada ONG (logo, nome exibido e cor), com uma rampa de cor derivada automaticamente do matiz escolhido, preservando contraste e legibilidade; aplicada à interface e ao portal público de denúncia.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com configurações por ONG, logo, nome exibido, cor e rampa de marca aplicada ao sistema e ao portal público.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF36</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Gerenciamento de bairros e tipos de ocorrência próprios de cada ONG. A existência do catálogo em si é indispensável (é usado por RF06/RF09); ser exclusivo de cada ONG, em vez de um catálogo inicial compartilhado, é o refinamento de isolamento tratado aqui.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com bairros e tipos de ocorrência próprios de cada ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF37</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Provisionamento automático de uma nova ONG ao ser cadastrada: tipos de ocorrência e modelos de permissão são copiados da semente da plataforma; bairros nascem vazios, por dependerem da cidade da ONG.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado no provisionamento automático da nova ONG.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF38</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Convite (e reenvio de convite) do primeiro coordenador de uma ONG recém-criada, a partir do console da plataforma — sem ele, uma ONG cadastrada (RF33) fica sem ninguém que consiga operá-la.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com convite, reenvio, expiração de token, e-mail e testes.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF40</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Seleção da ONG ativa e troca de organização sem necessidade de novo login, para usuários com mais de um vínculo. Com um único vínculo válido, a ONG ativa é resolvida automaticamente no login; vínculos pendentes, desativados ou de uma ONG suspensa não contam como ativos. A troca de organização invalida os dados em cache da ONG anterior.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com seleção da ONG ativa, resolução automática e invalidação do contexto anterior.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF41</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Modelos de permissão editáveis por ONG, usados para pré-preencher convites (RF02) e ajustáveis sem afetar outras ONGs.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com modelos editáveis e isolados por ONG.</td>
    </tr>
  </tbody>
</table>


---

## 4.4 Requisitos não funcionais

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">O que já temos / falta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF01</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Interface mobile-first, responsiva (360/390px, tablet, desktop).</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF02</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Autorização sempre validada no backend, nunca só na interface.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF03</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Isolamento entre ONGs, com quatro garantias sobre dado de domínio: uma ONG não lista, não abre, não altera e não revela a existência de dado de outra ONG (mensagem de erro, contagem, sugestão e tempo de resposta não podem diferenciar "não existe" de "existe em outra ONG"). A mesma garantia vale para o administrador da plataforma: por não ter vínculo com nenhuma ONG, ele não acessa dado de domínio de nenhuma delas — o impedimento é estrutural, não apenas uma verificação de permissão. A existência da própria ONG na plataforma é pública, por meio do seu slug.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado por contrato de isolamento e builders `orgQuery`/`orgMutation`, com testes de escopo.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF04</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Integridade do contexto da ONG ativa: a sessão carrega a ONG ativa; a troca de organização invalida o cache local da anterior; jobs e notificações assíncronas herdam a ONG do registro que as originou, nunca do ambiente de execução.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com ONG ativa na sessão, troca de organização e propagação do contexto em jobs/notificações.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF05</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Identidade visual por ONG (logo, nome, cor de marca), com um tema padrão neutro para a ONG que não personalizar.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com logo, nome, cor e rampa configuráveis por ONG, incluindo tema padrão.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF06</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Suporte a múltiplas ONGs (multi-tenant), com isolamento de dados entre elas. Revoga a versão anterior deste requisito, que previa suporte a uma única ONG e cidade.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Implementado com suporte a múltiplas ONGs e isolamento de dados entre organizações.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF07</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Conformidade formal com a LGPD fica fora do escopo desta etapa.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6DCE4;color:#2C3E50;font-weight:600;white-space:nowrap;">⬜ Won't</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ Planejado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Não implementado — fora de escopo</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF08</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Proteção anti-spam no portal público de denúncia fica fora do escopo desta etapa; o formulário permanece 100% público, inclusive para denúncia anônima.</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ Planejado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Não implementado — fora de escopo, decisão confirmada com a ONG (registrado em <code>convex/publicReports.ts</code>: "sem proteção anti-spam na v1")</td>
    </tr>
  </tbody>
</table>

---

## 4.5 Leitura da priorização

### 4.5.1 Panorama

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Situação</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Funcionais</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Não funcionais</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Total</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">38</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">6</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>44</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 Em andamento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">1</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">0</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>1</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ Planejado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">0</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">2</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>2</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>Total</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>39</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>8</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>47</strong></td>
    </tr>
  </tbody>
</table>


# 5. Casos de uso

*Autora: Tauani. Fonte: `docs/documentacao-casos-de-uso.md`. Escrito em setembro de 2026, durante a implementação do multi-tenant; o que mudou depois está no item 1 da seção 12.1.*


> Este documento acompanha o diagrama de casos de uso elaborado através da ferramenta Astah:

![Diagrama de Casos de Uso do Sistema OOPA](../OOPA-RPIV/assets/diagrama-de-casos-de-uso-multitenant.png)

## Atores

| Ator | Papel |
|---|---|
| **Denunciante anônimo** | Público em geral; registra denúncia pelo portal, sem login |
| **Voluntário de campo** | Membro da equipe que atua em campo: ocorrências, resgates, identificação de animal |
| **Veterinário** | Membro da equipe responsável pela parte clínica |
| **Coordenador da ONG** | Administrador do tenant: gestão, triagem, relatórios, adoção, castração |
| **Administrador da plataforma** | Não pertence a nenhuma ONG específica; provisiona novas organizações (tenants) na plataforma |

---

## UC01 — Registrar Ocorrência de Animal

| Campo | Descrição |
|---|---|
| **Identificação** | UC01 – Registrar Ocorrência de Animal |
| **Resumo** | Registro de uma ocorrência (categoria, gravidade, descrição, fotos) associada a um animal e/ou pessoa, de forma imutável, alimentando o histórico de risco. |
| **Ator Principal** | Voluntário de Campo, Veterinário ou Coordenador da ONG — qualquer um pode executar |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário autenticado com permissão de escrita no módulo Ocorrências; animal e/ou pessoa cadastrados no tenant. |
| **Pós-condições** | Ocorrência registrada de forma imutável e associada ao tenant do usuário; alerta de risco da pessoa recalculado quando aplicável; ação registrada no log de auditoria. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona "Nova ocorrência" a partir da ficha do animal, da pessoa ou da visão geral | Exibe formulário com categoria, gravidade, descrição e upload de fotos |
| Vincula o animal e/ou a pessoa envolvidos, quando existirem cadastros | Sugere cadastros compatíveis por busca |
| Preenche categoria, gravidade, descrição e anexa fotos | Valida os campos obrigatórios em tempo real |
| Confirma o registro | Grava a ocorrência de forma imutável, vinculada ao tenant do usuário logado; recalcula o alerta de risco da pessoa envolvida quando o histórico indicar padrão de gravidade; registra o evento no log de auditoria |

**Regras de Negócio, Restrições e Validações**
- Ocorrência é imutável: não existe edição direta de uma ocorrência já salva.
- É permitido registrar ocorrência sem animal e/ou sem pessoa vinculados, desde que a origem esteja identificada (ex.: triagem de denúncia, ver UC02).
- Toda ocorrência pertence a exatamente um tenant (ONG); não pode referenciar animais ou pessoas de outro tenant.

**Cenário Alternativo I – Corrigir uma ocorrência já registrada**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona uma ocorrência existente e escolhe "registrar correção" | Abre formulário pré-preenchido para uma nova ocorrência |
| Ajusta os dados e confirma | Grava uma nova ocorrência vinculada à original como correção, mantendo a original inalterada |

**Cenário de Exceção I – Campos obrigatórios ausentes**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta confirmar o registro sem preencher categoria ou gravidade | Bloqueia o envio e exibe mensagem indicando os campos pendentes |

**Cenário de Exceção II – Usuário sem permissão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta acessar "Nova ocorrência" sem permissão de escrita no módulo | Nega a ação no backend e exibe mensagem de acesso negado |

---

## UC02 — Gerenciar Denúncia Pública

| Campo | Descrição |
|---|---|
| **Identificação** | UC02 – Gerenciar Denúncia Pública |
| **Resumo** | Registro de uma denúncia anônima pelo público, sem login, e triagem feita pelo Coordenador da ONG, que converte a denúncia em ocorrência interna ou a arquiva. |
| **Ator Principal** | Coordenador da ONG (executa a triagem) |
| **Atores Secundários** | Denunciante anônimo (inicia o processo ao registrar a denúncia) |
| **Pré-condições** | Para a triagem: existe ao menos uma denúncia pendente; Coordenador autenticado com permissão no módulo Ocorrências. Para o registro: nenhuma, pois é intencionalmente sem login. |
| **Pós-condições** | Denúncia registrada e/ou triada; se convertida, uma nova ocorrência é criada; trilha de auditoria da decisão de triagem. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Denunciante acessa o portal público sem login | Exibe formulário de denúncia (categoria, descrição, fotos, localização, opção de anonimato) |
| Denunciante preenche e envia a denúncia | Grava a denúncia como pendente de triagem, vinculada ao tenant identificado pelo portal acessado |
| Coordenador acessa a fila de triagem | Lista denúncias pendentes com filtros por categoria, gravidade, bairro e status |
| Analisa uma denúncia e decide convertê-la | Cria uma nova ocorrência interna com os dados da denúncia e marca a denúncia como triada, registrando a decisão em auditoria |

**Regras de Negócio, Restrições e Validações**
- O portal público não exige login em nenhuma etapa.
- O denunciante pode optar por identificação ou anonimato completo.
- Cada instância do portal público está associada a exatamente uma ONG (tenant).

**Cenário Alternativo I – Arquivar denúncia improcedente**

| Ações do Ator | Ações do Sistema |
|---|---|
| Analisa a denúncia e decide arquivá-la, informando o motivo | Marca a denúncia como arquivada, sem gerar ocorrência, e registra o motivo em auditoria |

**Cenário de Exceção I – Denúncia com dados insuficientes**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta enviar sem preencher categoria e descrição mínima | Impede o envio e destaca os campos obrigatórios |

**Cenário de Exceção II – Denúncia fora da área de atuação da ONG**

| Ações do Ator | Ações do Sistema |
|---|---|
| Denunciante registra pelo portal de uma ONG, mas o caso não é da área dela | Aceita o registro normalmente (o vínculo é só com o tenant do portal acessado); na triagem, o Coordenador arquiva indicando o motivo "fora da área de atuação" |

---

## UC03 — Conduzir Fluxo de Adoção

| Campo | Descrição |
|---|---|
| **Identificação** | UC03 – Conduzir Fluxo de Adoção |
| **Resumo** | Avaliação do tutor, aviso de compatibilidade com o bairro, upload do termo assinado e acompanhamento pós-adoção, com geração automática de ocorrência quando o tutor não responde. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Animal com status disponível para adoção; pessoa interessada cadastrada. |
| **Pós-condições** | Adoção registrada; termo de adoção anexado; agenda de acompanhamento pós-adoção criada. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Inicia o processo de adoção a partir da ficha do animal | Exibe painel de avaliação do tutor, com histórico e alerta de risco |
| Preenche a avaliação e confirma a intenção de adoção | Exibe aviso não bloqueante de compatibilidade com o bairro |
| Faz upload do termo de adoção assinado em PDF | Associa o PDF ao animal e à pessoa |
| Confirma a conclusão do processo | Atualiza o status do animal para "adotado" e agenda o primeiro lembrete de acompanhamento em 3 meses |
| — | Decorridos os 3 meses, gera automaticamente um lembrete para a equipe contatar o tutor; sem resposta em 7 dias corridos, cria automaticamente uma ocorrência de visita |

**Regras de Negócio, Restrições e Validações**
- O aviso de compatibilidade com o bairro é apenas informativo — não bloqueia a adoção.
- O acompanhamento se repete a cada 6 meses após o primeiro contato.
- Ausência de resposta em 7 dias corridos gera ocorrência automática vinculada ao animal e à pessoa.

**Cenário Alternativo I – Devolução do animal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Registra a devolução em vez de concluir o fluxo | Reverte o status do animal para disponível e encerra os lembretes de acompanhamento pendentes |

**Cenário de Exceção I – Termo de adoção não enviado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta concluir a adoção sem anexar o termo assinado | Permite salvar como rascunho, mas impede marcar como concluída até o upload do termo |

**Cenário de Exceção II – Tutor não localizado após lembrete automático**

| Ações do Ator | Ações do Sistema |
|---|---|
| — | Ao não obter resposta do tutor em 7 dias após o lembrete, cria automaticamente uma ocorrência de "visita sem resposta" vinculada ao animal e à pessoa |

---

## UC04 — Gerenciar Solicitação de Resgate

| Campo | Descrição |
|---|---|
| **Identificação** | UC04 – Gerenciar Solicitação de Resgate |
| **Resumo** | Registro de uma solicitação de resgate (atropelamento, animal preso, comportamento agressivo, ferimento, filhotes abandonados) com gravidade, disparo de alerta imediato para gravidade alta e registro do desfecho do atendimento. |
| **Ator Principal** | Voluntário de Campo ou Coordenador da ONG |
| **Atores Secundários** | Veterinário — não registra nem executa a solicitação; apenas recebe o alerta imediato quando a gravidade é alta e ele optou por recebê-lo (RF18) |
| **Pré-condições** | Usuário autenticado com permissão no módulo Resgates. |
| **Pós-condições** | Solicitação registrada com gravidade; alerta disparado se gravidade alta; registro do desfecho do atendimento. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Registra a solicitação de resgate com tipo e gravidade | Grava a solicitação vinculada ao tenant e ao bairro informado |
| — | Se a gravidade for alta, notifica o Veterinário (ator secundário) e os demais usuários que optaram por receber o alerta |
| Registra o que foi feito no atendimento ao chamado | Atualiza o status da solicitação para atendida |

**Regras de Negócio, Restrições e Validações**
- O alerta de gravidade alta é opcional por usuário, conforme preferência de perfil.
- Toda solicitação pertence a um único tenant.

**Cenário Alternativo I – Encaminhar resgate para triagem como ocorrência**

| Ações do Ator | Ações do Sistema |
|---|---|
| Identifica que o resgate está relacionado a maus-tratos | Permite vincular a solicitação a uma ocorrência existente ou criar uma nova (ligação com UC01) |

**Cenário de Exceção I – Gravidade não informada**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta salvar sem selecionar a gravidade | Bloqueia o registro e solicita a informação, pois ela decide se há alerta imediato |

**Cenário de Exceção II – Nenhum usuário habilitado a receber alerta de gravidade alta**

| Ações do Ator | Ações do Sistema |
|---|---|
| — | Ao tentar notificar sobre um resgate de gravidade alta, não encontra usuários com a preferência ativada; registra o resgate como pendente de alerta e exibe aviso no painel inicial do coordenador |

---

## UC05 — Gerenciar Fila de Castração

| Campo | Descrição |
|---|---|
| **Identificação** | UC05 – Gerenciar Fila de Castração |
| **Resumo** | Organização da fila de solicitações de castração por ordem de chegada, com reordenação manual auditável, registro de conclusão e criação opcional do cadastro do animal. |
| **Ator Principal** | Veterinário |
| **Atores Secundários** | Coordenador da ONG — não reordena nem opera a fila; é apenas notificado quando uma castração é concluída, para fins de acompanhamento |
| **Pré-condições** | Usuário autenticado com permissão no módulo Castração. |
| **Pós-condições** | Fila atualizada; ordem registrada; auditoria da reordenação, se houver; opcionalmente, novo cadastro de animal criado; Coordenador notificado da conclusão. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Adiciona uma solicitação de castração à fila | Insere a solicitação ao final da fila, em ordem de chegada — FIFO |
| Reordena manualmente a fila, quando necessário | Atualiza a posição da solicitação e grava o evento no log de auditoria |
| Registra a conclusão de uma castração | Marca a solicitação como concluída e notifica o Coordenador da ONG (ator secundário) sobre a conclusão |
| Solicita, opcionalmente, a criação do cadastro do animal | Cria o cadastro do animal sem exigir microchip |

**Regras de Negócio, Restrições e Validações**
- A ordem padrão da fila é FIFO (ordem de chegada).
- Toda reordenação manual precisa ficar auditável.
- O Coordenador da ONG não reordena nem opera a fila diretamente; seu envolvimento se limita a receber a notificação de conclusão, para fins de acompanhamento operacional.

**Cenário Alternativo I – Cancelamento de solicitação na fila**

| Ações do Ator | Ações do Sistema |
|---|---|
| Cancela uma solicitação | Remove a solicitação da fila e registra o motivo do cancelamento |

**Cenário de Exceção I – Tentativa de reordenar sem permissão de gestão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Usuário com permissão apenas de leitura tenta reordenar a fila | Bloqueia a ação no backend (RNF02) e exibe mensagem de acesso negado |

---

## UC06 — Registrar Atendimento Veterinário

| Campo | Descrição |
|---|---|
| **Identificação** | UC06 – Registrar Atendimento Veterinário |
| **Resumo** | Registro de um atendimento clínico com seleção de serviços e insumos, cálculo automático do valor total, atualização do prontuário do animal e emissão de comprovante. |
| **Ator Principal** | Veterinário |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário marcado como veterinário no sistema; catálogos de Serviços e Insumos previamente cadastrados no tenant. |
| **Pós-condições** | Atendimento registrado no prontuário do animal; valor total calculado; comprovante disponível para emissão. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona animal, solicitante e inicia o atendimento | Exibe formulário com seleção de serviços e insumos do catálogo do tenant |
| Seleciona os serviços e insumos utilizados | Calcula automaticamente o valor total com base no catálogo (RF28) |
| Preenche dados clínicos (anamnese, diagnóstico, procedimentos, peso, temperatura) | Grava o registro no prontuário cronológico do animal (RF30) |
| Confirma o atendimento | Disponibiliza a emissão do comprovante de venda para impressão; verifica se o animal já tem microchip cadastrado e, se não, notifica a equipe |

**Regras de Negócio, Restrições e Validações**
- O valor total é sempre calculado a partir do catálogo — nunca digitado manualmente.
- Cada atendimento pertence a exatamente um tenant, e os catálogos usados precisam pertencer ao mesmo tenant.

**Cenário Alternativo I – Ler nota fiscal em XML para conferência de insumos**

| Ações do Ator | Ações do Sistema |
|---|---|
| Faz upload do XML da nota fiscal do fornecedor | Lê automaticamente número, valor e data da nota e exibe para confirmação do usuário antes de salvar |

**Cenário de Exceção I – Nenhum serviço ou insumo selecionado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta confirmar o atendimento sem selecionar ao menos um serviço | Impede a confirmação, pois não há como calcular o valor total |

**Cenário de Exceção II – Falha na leitura automática do XML**

| Ações do Ator | Ações do Sistema |
|---|---|
| Envia um arquivo XML corrompido ou fora do padrão da NF-e | Exibe mensagem de erro e libera o preenchimento manual dos dados da nota |

---

## UC07 — Identificar Animal por Microchip

| Campo | Descrição |
|---|---|
| **Identificação** | UC07 – Identificar Animal por Microchip |
| **Resumo** | Localização de um animal a partir do número do microchip, digitado ou lido por câmera com OCR, sempre com confirmação manual antes da busca. |
| **Ator Principal** | Voluntário de Campo, Veterinário ou Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário autenticado com permissão de leitura no módulo Animais. |
| **Pós-condições** | Animal localizado e ficha exibida, ou mensagem de "não encontrado". |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Aponta a câmera do celular para o microchip | Lê o microchip via OCR e devolve o número reconhecido para confirmação manual do ator |
| Confirma o número exibido | Busca o animal correspondente no cadastro do tenant atual e exibe a ficha completa |

**Regras de Negócio, Restrições e Validações**
- A leitura por OCR é sempre confirmada manualmente antes da busca — nunca é automática/silenciosa.
- A busca é restrita ao tenant do usuário logado.

**Cenário Alternativo I – Buscar por número digitado sem usar a câmera**

| Ações do Ator | Ações do Sistema |
|---|---|
| Digita o número do microchip manualmente | Realiza a busca diretamente, sem usar a leitura por câmera |

**Cenário de Exceção I – Animal não encontrado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Confirma um número de microchip que não corresponde a nenhum cadastro | Exibe mensagem de "nenhum animal encontrado" e oferece a opção de cadastrar um novo animal com esse microchip |

**Cenário de Exceção II – OCR não consegue ler o chip com confiança**

| Ações do Ator | Ações do Sistema |
|---|---|
| Captura a foto do chip | Não obtém um número legível e solicita nova foto ou digitação manual |

---

## UC08 — Gerenciar Equipe da ONG

| Campo | Descrição |
|---|---|
| **Identificação** | UC08 – Gerenciar Equipe da ONG |
| **Resumo** | Convite de novos usuários com permissões granulares por módulo (ou templates de perfil), aceite do convite e desativação de usuários. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Coordenador autenticado com permissão de gestão no módulo Equipe. |
| **Pós-condições** | Usuário convidado, com permissões atribuídas por módulo; ou usuário desativado; log de auditoria atualizado. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Informa o e-mail do novo membro e define permissões módulo a módulo | Gera um convite com token de expiração e envia um e-mail transacional notificando o convidado |
| — | Usuário convidado acessa o link, define a senha e a conta é ativada com as permissões definidas |
| Desativa um usuário, quando necessário | Revoga o acesso imediatamente e registra a ação em auditoria |

**Regras de Negócio, Restrições e Validações**
- Permissões são granulares por módulo, com quatro níveis: nenhum, leitura, escrita, gestão.
- Templates de perfil (Administrador ONG, Agente da Prefeitura, Voluntário de Campo, Pet Shop Parceiro, Leitura Restrita) agilizam a atribuição.
- Um usuário pertence a exatamente um tenant.

**Cenário Alternativo I – Aplicar template de permissão em vez de configurar manualmente**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona um template de perfil pronto | Preenche automaticamente as permissões do convite, permitindo ajustes pontuais antes de enviar |

**Cenário de Exceção I – Token de convite expirado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Usuário convidado tenta acessar o link após o prazo de expiração | Recusa o acesso e oferece a opção de solicitar um novo convite |

**Cenário de Exceção II – E-mail já vinculado a outro tenant**

| Ações do Ator | Ações do Sistema |
|---|---|
| Coordenador convida um e-mail que já possui conta ativa em outra ONG da plataforma | Impede a duplicidade e exibe mensagem explicando que o e-mail já está vinculado a outra organização |

---

## UC09 — Provisionar ONG na Plataforma

| Campo | Descrição |
|---|---|
| **Identificação** | UC09 – Provisionar ONG na Plataforma |
| **Resumo** | Criação de uma nova ONG (tenant) na plataforma, com dados institucionais e o primeiro usuário administrador, garantindo isolamento de dados frente às demais organizações. |
| **Ator Principal** | Administrador da Plataforma |
| **Atores Secundários** | — |
| **Pré-condições** | Administrador da plataforma autenticado com permissão de provisionamento. |
| **Pós-condições** | Nova ONG criada como tenant isolado; dados institucionais cadastrados; primeiro usuário administrador convidado. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Inicia o cadastro de uma nova ONG | Exibe formulário com razão social, CNPJ, endereço e logotipo |
| Preenche os dados institucionais e informa o e-mail do responsável | Cria o novo tenant, isolado dos demais, associa a ele os dados informados e envia um e-mail transacional convidando o responsável |
| — | O responsável convidado aceita o convite, define a senha e a conta é ativada como administradora daquele tenant |

**Regras de Negócio, Restrições e Validações**
- Cada tenant possui seus próprios dados de animais, pessoas, ocorrências etc., sem visibilidade cruzada entre ONGs.
- O CNPJ da ONG deve ser único em toda a plataforma.

**Cenário Alternativo I – Suspender temporariamente uma ONG**

| Ações do Ator | Ações do Sistema |
|---|---|
| Identifica a necessidade de suspender o acesso de uma ONG (ex.: inadimplência, encerramento de parceria) | Bloqueia o acesso de todos os usuários daquele tenant, preservando os dados |

**Cenário de Exceção I – CNPJ já cadastrado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta cadastrar uma ONG com CNPJ já existente na plataforma | Impede o cadastro duplicado e exibe mensagem de erro |

**Cenário de Exceção II – Falha no envio do convite inicial**

| Ações do Ator | Ações do Sistema |
|---|---|
| — | Ao tentar enviar o e-mail de convite e o serviço estar indisponível, mantém a ONG criada, registra a falha e permite reenvio manual do convite |

---

## UC10 — Gerar Relatórios Operacionais

| Campo | Descrição |
|---|---|
| **Identificação** | UC10 – Gerar Relatórios Operacionais |
| **Resumo** | Consulta consolidada de indicadores operacionais (castrações, denúncias, atendimentos urgentes, atendimentos veterinários/financeiros, acompanhamento pós-adoção), com filtro por período e exportação em CSV. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Coordenador autenticado com permissão de leitura no módulo Relatórios; existem dados operacionais no tenant. |
| **Pós-condições** | Relatório exibido em tela e, quando solicitado, exportado em CSV. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Acessa o hub de relatórios e escolhe um tipo | Exibe os filtros de período disponíveis para aquele relatório |
| Aplica os filtros desejados | Consolida e exibe os dados agregados, restritos ao tenant do usuário |
| Solicita exportação | Gera um arquivo CSV para download |

**Regras de Negócio, Restrições e Validações**
- Todo relatório é calculado apenas com dados do tenant do usuário — nunca cruza dados entre ONGs diferentes.
- Os filtros de período seguem o mesmo padrão usado no calendário (este mês, mês passado, últimos 30 dias, personalizado).

**Cenário Alternativo I – Repetir a exportação com novos filtros**

| Ações do Ator | Ações do Sistema |
|---|---|
| Altera os filtros após uma primeira exportação | Recalcula os dados e permite nova exportação sem recarregar a tela |

**Cenário de Exceção I – Nenhum dado no período selecionado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Aplica um filtro sem resultados | Exibe mensagem "nenhum dado encontrado para o período", em vez de um relatório vazio sem explicação |

---

## UC11 — Gerenciar Cadastro de Animais

| Campo | Descrição |
|---|---|
| **Identificação** | UC11 – Gerenciar Cadastro de Animais |
| **Resumo** | Manutenção do cadastro de animais do tenant: registrar, consultar, editar dados (espécie, porte, saúde, foto, status) e encerrar o cadastro quando aplicável, mantendo o histórico consistente para os demais módulos (ocorrências, resgates, adoção, atendimentos). |
| **Ator Principal** | Voluntário de Campo ou Coordenador|
| **Atores Secundários** | Veterinário — não cadastra nem edita diretamente pelo módulo Animais; apenas consulta os dados gerais do cadastro (espécie, porte, status) ao preparar um atendimento, e é informado quando esses dados são alterados por outro membro da equipe |
| **Pré-condições** | Usuário autenticado com permissão no módulo Animais. |
| **Pós-condições** | Cadastro criado, atualizado ou consultado, sempre restrito ao tenant do usuário; ação registrada no log de auditoria quando há alteração. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona "Novo animal" ou acessa a ficha de um animal existente | Exibe formulário com espécie, porte, saúde, foto e status |
| Preenche ou edita os dados e confirma | Valida os campos obrigatórios, grava o cadastro vinculado ao tenant do usuário, registra a alteração em auditoria e disponibiliza os dados atualizados para consulta do Veterinário (ator secundário) |
| Consulta a listagem de animais, com filtros | Exibe apenas os animais cadastrados no tenant ativo |

**Regras de Negócio, Restrições e Validações**
- Todo animal pertence a exatamente um tenant; nenhuma listagem, ficha ou edição alcança animal de outra ONG.
- O cadastro pode existir sem microchip (ver Cenário Alternativo I).

**Cenário Alternativo I – Cadastro sem microchip no momento**

| Ações do Ator | Ações do Sistema |
|---|---|
| Salva o cadastro sem informar o número de microchip | Permite salvar normalmente; o microchip pode ser adicionado depois |

**Cenário de Exceção I – Usuário sem permissão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta editar um cadastro sem permissão de escrita no módulo | Nega a ação no backend e exibe mensagem de acesso negado |

---

## UC12 — Gerenciar Cadastro de Pessoas

| Campo | Descrição |
|---|---|
| **Identificação** | UC12 – Gerenciar Cadastro de Pessoas |
| **Resumo** | Manutenção do cadastro de pessoas do tenant (tutores, denunciantes, solicitantes), incluindo dados pessoais, endereço/bairro, registro de CadÚnico quando aplicável, e os papéis que a pessoa desempenha. |
| **Ator Principal** | Voluntário de Campo ou Coordenador |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário autenticado com permissão no módulo Pessoas. |
| **Pós-condições** | Cadastro de pessoa criado ou atualizado, restrito ao tenant; papéis da pessoa atualizados; alerta de tutor recalculado quando aplicável. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona "Nova pessoa" ou acessa um cadastro existente | Exibe formulário com dados pessoais, CPF/RG, endereço e bairro |
| Preenche ou edita os dados e confirma | Valida unicidade de CPF/RG dentro do tenant e grava o cadastro |
| Ajusta manualmente os papéis da pessoa (tutor, denunciante, solicitante), quando necessário | Atualiza os papéis associados à pessoa |

**Regras de Negócio, Restrições e Validações**
- CPF/RG é único por tenant; a mesma pessoa pode existir, sem conflito, em ONGs diferentes.
- Uma pessoa pode acumular múltiplos papéis simultaneamente.
- O alerta de risco do tutor considera apenas o histórico de ocorrências do tenant ativo.

**Cenário Alternativo I – Papel derivado automaticamente**

| Ações do Ator | Ações do Sistema |
|---|---|
| Vincula a pessoa a uma ocorrência, denúncia ou solicitação de resgate/castração | Deriva e atribui automaticamente o papel correspondente, sem exigir edição manual |

**Cenário de Exceção I – CPF/RG já cadastrado no tenant**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta cadastrar uma pessoa com CPF/RG já existente no mesmo tenant | Impede o cadastro duplicado e sugere o cadastro já existente |

---

## UC13 — Gerenciar Configurações da ONG

| Campo | Descrição |
|---|---|
| **Identificação** | UC13 – Gerenciar Configurações da ONG |
| **Resumo** | Administração dos parâmetros próprios do tenant: dados institucionais, identidade visual (marca), catálogos locais (bairros, tipos de ocorrência, serviços e insumos) e modelos de permissão usados nos convites. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Coordenador autenticado com permissão de gestão no módulo Configurações. |
| **Pós-condições** | Configuração do tenant atualizada; alteração registrada em auditoria; nenhuma outra ONG é afetada. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Acessa a área de configurações e escolhe uma seção (dados institucionais, marca, catálogos ou modelos de permissão) | Exibe o formulário correspondente, pré-preenchido com os valores atuais do tenant |
| Ajusta os dados e confirma | Valida os campos, grava a alteração restrita ao tenant e registra em auditoria |

**Regras de Negócio, Restrições e Validações**
- Toda configuração pertence a exatamente um tenant; alterações nunca afetam outras ONGs.
- Catálogos locais (bairros, tipos de ocorrência, serviços, insumos) nascem de uma semente da plataforma no provisionamento (ver UC09) e depois evoluem de forma independente por ONG.
- A cor de marca gera automaticamente uma rampa de cores com contraste e legibilidade preservados.

**Cenário Alternativo I – ONG não personaliza a marca**

| Ações do Ator | Ações do Sistema |
|---|---|
| Não define logo, nome de exibição ou cor | Aplica o tema neutro padrão da plataforma |

**Cenário de Exceção I – Usuário sem permissão de gestão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Usuário com permissão apenas de leitura tenta alterar uma configuração | Bloqueia a ação no backend e exibe mensagem de acesso negado |

# 6. Diagrama de classes

*Autora: Milena. Fonte: `docs/documentacao-diagrama-de-classes.md`, seções 1 a 6 (a seção 7 é do Marco 2). Escrito em setembro de 2026, antes da implementação do multi-tenant; o que mudou depois está no item 5 da seção 12.1.*


Este documento descreve o diagrama unificado do sistema de gestão da ONG. As seções organizam a leitura da imagem por assunto: pessoas e animais, ocorrências, solicitações, adoções, atendimentos veterinários e administração.

![Diagrama de classes do sistema](../OOPA-RPIV/assets/diagrama-de-classes.png)


## 6.1 Notação e escopo

Nas associações, `1` significa exatamente um, `0..1` significa zero ou um, e `0..*` significa zero ou vários. Nos atributos, `[0..1]` indica um valor opcional e `[]` indica uma coleção. O sinal `-` indica atributos privados e o sinal `+` indica operações públicas.

## 6.2 Pessoas, animais e ocorrências

| Classe | Responsabilidade |
|---|---|
| `Pessoa` | Mantém nome, CPF, telefone, e-mail, data de nascimento, papéis e observações. Permite atualizar o cadastro. |
| `Animal` | Mantém nome, microchip opcional, espécie, sexo, porte, raça aparente, pelagem, castração, vacinação e status atual. Permite atualizar cadastro, alterar status, adicionar foto e registrar adoção. |
| `FotoAnimal` | Armazena arquivo, descrição opcional e data de criação da foto. |
| `Ocorrencia` | Registra data, gravidade, descrição do local, descrição do fato e indicação de atribuição a uma pessoa. |
| `TipoOcorrencia` | Classifica ocorrências por nome e categoria, com exigência de foto, gravidade padrão e indicador de ativo. Permite ativação e desativação. |
| `HistoricoResponsabilidade` | Registra início, fim opcional e tipos de início e fim da responsabilidade de uma pessoa por um animal. Permite iniciar e encerrar o vínculo. |

### Relacionamentos e regras

- Toda ocorrência é classificada por exatamente um tipo; um tipo pode classificar várias ocorrências.
- Uma ocorrência pode estar associada a no máximo uma pessoa; uma pessoa pode possuir várias ocorrências.
- Cada histórico de responsabilidade pertence a exatamente uma pessoa e um animal. Pessoas e animais podem possuir vários registros históricos.
- Para cada animal, pode existir no máximo um `HistoricoResponsabilidade` com `fim` não preenchido, conforme a restrição explícita na imagem.
- As associações `inicia` e `encerra`, entre ocorrência e histórico, são opcionais e limitadas a um em ambas as extremidades.
- A associação `responsavelAtual` permite que um animal tenha no máximo uma pessoa responsável no momento e que uma pessoa seja responsável por vários animais.
- Um animal pode ter várias fotos; cada foto pertence a exatamente um animal.

### Enumerações

| Enumeração | Valores representados |
|---|---|
| `PapelPessoa` | `TUTOR`, `DENUNCIANTE`, `SOLICITANTE_CASTRACAO`, `SOLICITANTE_RESGATE` |
| `EspecieAnimal` | `CAO`, `GATO` |
| `SexoAnimal` | `MACHO`, `FEMEA` |
| `PorteAnimal` | `MEDIO`, `PEQUENO`, `GRANDE` |
| `Gravidade` | `BAIXA`, `MEDIA`, `ALTA` |

## 6.3 Denúncias e resgates

| Classe | Responsabilidade |
|---|---|
| `DenunciaPublica` | Mantém nome e contato opcionais do denunciante, tipo, descrição, localização, fotos, status e data de criação. Permite converter a denúncia em ocorrência ou arquivá-la. |
| `SolicitacaoResgate` | Mantém tipo, gravidade, descrição do solicitante, localização, status, descrição da ONG, fotos e data de criação. Permite alterar o status e registrar a descrição da ONG. |
| `Bairro` | Padroniza a localização dos registros por nome e indicador de ativo. Permite ativação e desativação. |

### Relacionamentos e regras

- Uma denúncia pode ser convertida em no máximo uma ocorrência, e uma ocorrência pode ter origem em no máximo uma denúncia.
- Cada denúncia está localizada em exatamente um bairro; um bairro pode concentrar várias denúncias.
- Uma pessoa pode residir em no máximo um bairro; um bairro pode estar associado a várias pessoas.
- Cada solicitação de resgate está localizada em um bairro e pode ter no máximo uma pessoa solicitante identificada. Uma pessoa pode solicitar vários resgates.
- A associação `relacionadaA` conecta a solicitação de resgate ao animal envolvido.
- Cada solicitação de resgate é registrada por exatamente um usuário; um usuário pode registrar várias solicitações.

## 6.4 Castrações, adoções e atendimentos veterinários

| Classe | Responsabilidade |
|---|---|
| `SolicitacaoCastracao` | Mantém data da solicitação, data agendada opcional, status, observações e data de criação. Permite agendar, reagendar, cancelar, concluir e reordenar na fila. |
| `AcompanhamentoAdocao` | Mantém data prevista, status, número de tentativas e resultado opcional. Permite registrar contato. |
| `AtendimentoVeterinario` | Mantém data, tipo de atendimento, histórico e status. Permite concluir ou cancelar o atendimento. |

### Relacionamentos e regras

- Cada solicitação de castração é feita por exatamente uma pessoa e registrada por exatamente um usuário. Pessoas e usuários podem estar associados a várias solicitações.
- Uma solicitação de castração pode estar relacionada a no máximo um animal; um animal pode estar relacionado a várias solicitações.
- A data agendada é opcional, permitindo registrar a demanda antes de definir o atendimento.
- Cada acompanhamento de adoção está associado a exatamente um animal e à participação de exatamente uma pessoa. Animais e pessoas podem estar associados a vários acompanhamentos.
- Cada atendimento veterinário está associado a exatamente um animal e é realizado por exatamente um usuário. Um animal pode receber vários atendimentos, e um usuário pode realizar vários atendimentos.
- Um atendimento veterinário pode ter no máximo uma pessoa solicitante identificada; uma pessoa pode solicitar vários atendimentos.
- `Pessoa` representa quem participa dos processos da ONG, enquanto `Usuario` representa quem opera o sistema. A imagem não apresenta associação direta entre essas classes.

## 6.5 Usuários, notificações e auditoria

| Classe | Responsabilidade |
|---|---|
| `Usuario` | Mantém nome, e-mail, situação ativa, telefone, organização, permissões, último acesso e indicadores de veterinário e recebimento de alertas de resgate. Permite atualizar cadastro e permissões, ativar, desativar e verificar permissão. |
| `Notificacao` | Mantém tipo, título, mensagem, referência à entidade, indicador de leitura, data de criação e data de leitura opcional. Permite marcar a mensagem como lida. |
| `RegistroAuditoria` | Mantém ação, tipo e identificador da entidade, resumo, metadados e data de criação. Permite registrar auditoria. |

### Relacionamentos e regras

- Um usuário pode receber várias notificações; cada notificação pertence a exatamente um usuário.
- Um usuário pode realizar várias ações auditadas. Cada registro de auditoria pode estar associado a no máximo um usuário, permitindo registros sem usuário identificado.
- Os campos `lida` e `dataLeitura` permitem acompanhar a leitura das notificações.
- As permissões aparecem como uma coleção de strings em `Usuario`, acompanhadas da operação `verificarPermissao()`.

## 6.6 Configuração da ONG

`ConfiguracaoONG` reúne razão social, nome fantasia, CNPJ, inscrição estadual, endereço, telefone, e-mail, logotipo e data de atualização. Os campos opcionais estão identificados por `[0..1]` na imagem. As operações `atualizarDadosInstitucionais()` e `alterarLogo()` representam a manutenção dessas informações.

Cada configuração está localizada em exatamente um bairro; um bairro pode estar associado a várias configurações. O atributo `ativo` de `Bairro` permite controlar sua disponibilidade no cadastro.



# 7. Diagramas de sequência

*Autora: Izabel. Fonte: `docs/diagrama-sequencia.md`. Os diagramas estão em resolução original e podem ser ampliados no leitor de PDF.*

::: {.seq}

## UC01 — Registrar Ocorrência de Animal
Registro de uma ocorrência (categoria, gravidade, descrição, fotos) associada a um animal e/ou pessoa, de forma imutável, alimentando o histórico de risco.

**Ator Principal** Voluntário de Campo, Veterinário ou Coordenador da ONG — qualquer um pode executar

![Registrar ocorrência de animal](../OOPA-RPIV/assets/diagrama-de-sequencia-uc01-registrar-ocorrencia-animal.png)


<div class="pb"></div>

## UC02 — Gerenciar denúncia pública
Registro de uma denúncia anônima pelo público, sem login, e triagem feita pelo Coordenador da ONG, que converte a denúncia em ocorrência interna ou a arquiva.

**Ator Principal:** Coordenador da ONG (executa a triagem)

**Atores Secundários:** Denunciante anônimo (inicia o processo ao registrar a denúncia)

![Gerenciar denúncia pública](../OOPA-RPIV/assets/diagrama-de-sequencia-uc02-gerenciar-denuncia-publica.png)


<div class="pb"></div>

## UC03 — Conduzir Fluxo de Adoção
valiação do tutor, aviso de compatibilidade com o bairro, upload do termo assinado e acompanhamento pós-adoção, com geração automática de ocorrência quando o tutor não responde.

**Ator Principal:** Coordenador da ONG

![Conduzir fluxo de adoção](../OOPA-RPIV/assets/diagrama-de-sequencia-uc03-conduzir-fluxo-de-adocao.png)


<div class="pb"></div>

## UC04 — Gerenciar Solicitação de Resgate
Registro de uma solicitação de resgate (atropelamento, animal preso, comportamento agressivo, ferimento, filhotes abandonados) com gravidade, disparo de alerta imediato para gravidade alta e registro do desfecho do atendimento.

**Ator Principal:** Voluntário de Campo ou Coordenador da ONG

![Gerenciar Solicitação de Resgate](../OOPA-RPIV/assets/diagrama-de-sequencia-uc04-gerenciar-solicitacao-de-resgate.png)


<div class="pb"></div>

## UC05 — Gerenciar Fila de Castração
Organização da fila de solicitações de castração por ordem de chegada, com reordenação manual auditável, registro de conclusão e criação opcional do cadastro do animal.

**Ator Principal:** Coordenador da ONG ou Veterinário

![Gerenciar Fila de Castração](../OOPA-RPIV/assets/diagrama-de-sequencia-uc05-gerenciar-fila-de-castracao.png)


<div class="pb"></div>

## UC06 — Registrar Atendimento Veterinário
Registro de um atendimento clínico com seleção de serviços e insumos, cálculo automático do valor total, atualização do prontuário do animal e emissão de comprovante.

**Ator Principal:** Veterinário

![Registrar Atendimento Veterinário](../OOPA-RPIV/assets/diagrama-de-sequencia-uc06-registrar-atendimento-veterinario.png)


<div class="pb"></div>

## UC07 — Identificar Animal por Microchip
Localização de um animal a partir do número do microchip, digitado ou lido por câmera com OCR, sempre com confirmação manual antes da busca.

**Ator Principal:** Voluntário de Campo

![Identificar animal por microchip](../OOPA-RPIV/assets/diagrama-de-sequencia-uc07-identificar-animal-por-microchip.png)

:::

# 8. Diagramas de componentes e de pacotes

*Autor: GBotelhoS. Fonte: `docs/documentacao-diagramas-de-componentes-e-pacotes.md`, seções 1 e 2 (a seção 3 é do Marco 2). Escrito em setembro de 2026, durante a implementação do multi-tenant; o que mudou depois está nos itens 3 e 4 da seção 12.1.*


## 8.1 Diagrama de Componentes

![Diagrama de Componentes do Sistema OOPA](../OOPA-RPIV/assets/diagrama-de-componentes.png)


### 8.1.1 O que este tipo de diagrama mostra

Um diagrama de componentes UML mostra as peças de software que existem fisicamente em execução (interfaces web, serviços de backend, sistemas de terceiros) e as dependências de chamada entre elas. Ele não mostra atores nem lógica interna, mostra "caixas que conversam com caixas" — por isso esta versão não traz atores (Denunciante, Voluntário, Coordenador, Veterinário): eles pertencem ao diagrama de casos de uso (`docs/documentacao-casos-de-uso.md`), não a este.

### 8.1.2 Componentes do sistema

**Portal Público de Denúncia**: a única porta de entrada que não exige login. A rota multi-tenant prevista é `/o/{slug}/denuncia`: como não há login, é essa parte da URL que diz ao sistema **para qual organização** aquela denúncia é destinada. Hoje a rota ainda é `/denuncia`, sem o slug — o `resolvePublicOrganization` (`convex/lib/organizations.ts`) já existe para resolver a ONG a partir do slug, mas o roteamento por slug em si segue pendente (nota laranja no diagrama).

**Cliente Web SPA**: a aplicação React autenticada. O schema já suporta uma conta com vínculo em mais de uma ONG (tabela `memberships`), mas a resolução hoje é implícita — `resolveDefaultMembership` (`convex/lib/auth.ts`) escolhe um vínculo padrão; um seletor de organização na interface segue pendente (nota laranja no diagrama).

**Convex API**: o componente central. Concentra as *queries* (leitura), *mutations* (escrita) e *actions* (chamadas a serviços externos) do backend. É nele que o Portal e a SPA "batem" através da interface fornecida `ConvexAPI` (o círculo, notação de interface fornecida em UML).

A partir da Convex API, seis sub-componentes são acionados:

- **Convex Auth** (`sessão + ONG ativa`): autentica a conta (`@convex-dev/auth`) e resolve o vínculo/ONG ativa da sessão (`getCurrentUser`, `convex/lib/auth.ts`). É também esta camada — não um componente separado — que expõe o guard `requireOrganizationId`/`requirePermission`, chamado manualmente no início de cada função de domínio sensível. A ADR 0001 previa builders `orgQuery`/`orgMutation` e uma regra de ESLint para tornar essa chamada obrigatória em tempo de compilação; **nenhum dos dois existe no código hoje** — o isolamento depende de cada função lembrar de chamar o guard (nota laranja no diagrama, porque é exatamente o padrão que a própria ADR chamou de "o modo de falha que se quer eliminar").
- **Organizations & Memberships**: as tabelas do tenant. `organizations` é a raiz (nome, cidade, slug); `memberships` liga conta e ONG e é onde a permissão realmente mora — a mesma conta pode ser `manage` numa ONG e `read` em outra. O Convex Auth consulta esta camada para resolver o vínculo efetivo.
- **Módulos de Domínio**: os arquivos de domínio do backend (`dogs`, `people`, `occurrences`, `rescues`, `castration`, `appointments`, `services`/`supplies`, `medical_records`, `public_reports`, `bairros`, `occurrence_types`, `notifications`, `audit`, entre outros). Quase toda tabela de domínio carrega `organization_id` e todo índice de listagem o usa como primeiro campo; a garantia de que o campo certo é usado vem do Convex Auth (`actor` + `organizationId`), não de um mecanismo do próprio banco.
- **Convex Storage**: gera URLs assinadas para upload e leitura de arquivos (fotos, XML/PDF de nota fiscal).
- **Convex Cron Jobs**: tarefa agendada (`crons.ts`) que dispara diariamente `adoptionFollowups.runDaily` para todas as ONGs.
- **Integração OCR** e **Integração de E-mail**: *actions* Convex que chamam serviços externos — a fronteira que separa "código do sistema" de "serviço de terceiro".

### 8.1.3 Sistemas externos

Fora da fronteira do sistema, em amarelo, estão os serviços de terceiros:

- **OCR.space API**: faz a leitura por OCR do número do microchip a partir de uma foto (`convex/ocrRecognize.ts`).
- **Resend**: envia e-mails transacionais (convite de novo usuário, redefinição de senha) a partir de `convex/emails.ts`.

As setas tracejadas rotuladas `«call»` indicam que as integrações da Convex API invocam esses serviços via *actions*.

### 8.1.4 Legenda de cores e bordas

| Elemento | Significado |
|---|---|
| Caixa azul | Componente que é código do próprio Sistema OOPA |
| Caixa amarela | Sistema externo (serviço de terceiro) |
| Nota de borda laranja | Item do desenho multi-tenant ainda pendente de implementação |


## 8.2 Diagrama de Pacotes

![Diagrama de Pacotes do Sistema OOPA](<../OOPA-RPIV/assets/Diagrama de pacotes v2.png>)


### 8.2.1 Estereótipos de pacote 

- **`«subsystem»`** no **Frontend** e no **Backend**, os dois grandes subsistemas que compõem o sistema.
- **`«framework»`** no `convex._generated` e no `convex.lib`: segundo a própria definição do livro, esse estereótipo marca um pacote que representa uma biblioteca ou framework externo, e é exatamente isso: código que o Convex gera ou fornece, não código que eu escrevo.

### 8.2.2 Frontend: SPA (Vite + React + TypeScript)

- **`src.app`**: rotas, layouts e páginas. Inclui também as rotas públicas do portal de denúncia (com o slug da ONG na URL), o que conecta este pacote ao componente "Portal Público de Denúncia" do outro diagrama.
- **`src.components`**: componentes de domínio e os componentes de interface do shadcn/ui.
- **`src.hooks`**: hooks compartilhados. É aqui que ficam as chamadas de dados ao Convex (`useQuery`/`useMutation`), por isso é este pacote (e não `src.app`) quem importa diretamente o código gerado pelo Convex.
- **`src.lib`**: utilitários puros: formatadores, validações e regras de permissão do lado do cliente.

### 8.2.3 A ponte gerada: `convex._generated`

Esse pacote `«framework»` é gerado automaticamente pelo Convex a partir do schema e das funções do backend, por isso foi deixada uma nota UML anexada a ele explicando a origem, em vez de forçar um rótulo de dependência que não existe. O backend e o frontend **importam** (`«import»`) esse código gerado para terem chamadas tipadas, sem escrever manualmente a assinatura de cada função.

### 8.2.4 Backend: Convex

- **Autenticação, Permissões e Organizações**: contém `auth`, `users`, `permissions`, `permissionTemplates` e, agora, **`organizations`** (novo, planejado): a entidade que representa cada ONG-cliente do sistema e o mecanismo de isolamento de dados entre elas. É o pacote fundação de todo o multi-tenant.
- **Cadastros Base**: `dogs`, `people`, `bairros`, `occurrenceTypes`, `dogPhotos`, os cadastros que já existem hoje.
- **Operação**: `occurrences`, `adoptions`, `personDogHistory`, os fluxos de ocorrência e adoção.
- **Novos Módulos (Fase 12+)**: `rescues`, `castration`, `appointments`, `publicReports`, `services`, os módulos pedidos pela ONG na segunda rodada de ajustes, ainda em construção.
- **Transversais**: `notifications`, `audit` e outros itens ainda planejados (marcados com `*`), funcionalidades que atravessam todos os domínios acima.
- **`convex.lib`** *(`«framework»`)*: biblioteca de apoio do próprio Convex (armazenamento de arquivos, exportação CSV, paginação, leitura de XML de nota fiscal).

### 8.2.7 Legenda

| Elemento | Significado |
|---|---|
| `«subsystem»` | Subsistema / código próprio do time (Frontend, Backend) |
| `«framework»` | Biblioteca ou código gerado pelo Convex |
| Destaque laranja | Conteúdo novo, introduzido pela mudança para multi-tenant |



# 9. Arquitetura e proposta multi-tenant

*Autor: Pietro. Fonte: `docs/arquitetura-multi-tenant.md`. Escrito em setembro de 2026, antes da implementação: o "hoje" do texto é o sistema single-tenant. O que mudou depois está no item 2 da seção 12.1 e no capítulo 11.*


Documento técnico — parceria com a ONG OPAA · RP4 · Agosto de 2026

Parte 1: como a arquitetura atual está desenhada e por quê. Parte 2: o que muda para suportar múltiplas ONGs.

---

## Parte 1 — A arquitetura atual: como está e por que está assim

Esta seção descreve a arquitetura do sistema OOPA exatamente como ela existe hoje no repositório, com base em `docs/sistema/architecture.md`, no schema do banco (`convex/schema.ts`), no módulo de permissões (`convex/permissions.ts`), nas rotas do frontend (`src/app/routes.tsx`) e na organização real dos arquivos do projeto. Nenhum código foi alterado para a produção deste documento — é um retrato do estado atual.

### 1.1 Visão geral e stack

O OOPA é uma SPA (aplicação de página única) mobile-first construída com Vite, React e TypeScript, estilizada com Tailwind CSS v4 e componentes shadcn/ui versionados no próprio repositório. O backend inteiro roda sobre o Convex: banco de dados, funções de leitura e escrita, autenticação, tempo real e jobs agendados são todos fornecidos pela mesma plataforma, sem um servidor de aplicação separado. Testes de unidade e componente usam Vitest e Testing Library; testes end-to-end usam Playwright; ESLint e Prettier mantêm o padrão de código.

- **Por que essa escolha:** concentrar banco, funções, autenticação e tempo real em uma única plataforma (Convex) elimina a necessidade de montar e manter um backend próprio, um ORM, um sistema de autenticação e uma camada de sincronização em tempo real separadamente — decisão coerente com o tamanho da equipe (projeto acadêmico com prazo fixo) e com o princípio de simplicidade adotado desde o início.

### 1.2 Princípios de arquitetura declarados no projeto

O arquivo `docs/sistema/architecture.md` registra formalmente os princípios que orientam toda decisão técnica do projeto:

> "Mobile-first, responsivo, sem app nativo e sem funcionamento offline."

> "Uma ONG e uma cidade; não desenhar multi-tenant até existir requisito real."

> "Convex é a única camada backend: banco, queries, mutations, actions, auth, realtime e jobs."

> "Frontend deve ser uma SPA Vite/React com shadcn/ui versionado no repositório."

> "Toda regra de permissão deve ser validada no backend, mesmo quando a UI já esconder a ação."

Esses cinco princípios explicam praticamente todas as decisões estruturais descritas a seguir — em especial o segundo, que é o ponto central deste documento: o sistema foi deliberadamente desenhado para servir a uma única ONG, em uma única cidade, e essa é hoje uma restrição arquitetural explícita, não uma limitação acidental.

### 1.3 Organização de pastas e camadas

A estrutura de diretórios segue exatamente as camadas descritas em `docs/sistema/architecture.md`:

```
src/app             Composição global, providers, rotas e bootstrap
src/components      Componentes de domínio reutilizáveis
src/components/ui   Componentes shadcn adicionados via CLI
src/lib             Utilitários puros compartilhados
convex              Schema, queries, mutations, actions e jobs
docs                Decisões e referências de produto
e2e                 Fluxos Playwright
```

Dentro de `convex/` não há subpastas por módulo de negócio — os arquivos são organizados por domínio, um arquivo por entidade principal (`dogs.ts`, `people.ts`, `occurrences.ts`, `adoptions.ts`, `notifications.ts`, `permissionTemplates.ts`, `users.ts`, `bairros.ts`, `occurrenceTypes.ts`, `audit.ts`, `ocr.ts`, `exports.ts`, `bootstrap.ts`), cada um reunindo suas próprias queries, mutations e, quando necessário, actions. Uma pasta `convex/lib/` concentra utilitários compartilhados entre esses domínios, como autenticação (`lib/auth.ts`), paginação (`lib/pagination.ts`), armazenamento (`lib/storage.ts`) e regras específicas de um domínio que são reaproveitadas em mais de um arquivo (`lib/dogs.ts`).

- **Por que está assim:** organizar por domínio (e não por camada técnica genérica, como "controllers"/"services"/"repositories") mantém cada arquivo do tamanho de um recurso de negócio inteiro, o que é o padrão recomendado pelo próprio Convex e reduz a distância entre "onde procuro a regra de X" e "onde ela está escrita".

#### 1.3.1 "Em camadas" e "Convex" não são a mesma coisa

Vale separar dois conceitos que parecem competir, mas não competem: arquitetura em camadas é um padrão de organização de código — separar por responsabilidade (apresentação, negócio, acesso a dados, banco) para que cada parte possa mudar sem quebrar as outras. Convex é uma tecnologia — uma plataforma que empacota banco de dados, execução de funções de servidor, autenticação e tempo real num produto só. O OOPA é, sim, organizado em camadas; o que é particular do Convex é como duas dessas camadas — negócio e acesso a dados — ficam fundidas dentro dele, como o quadro abaixo mostra.

#### 1.3.2 Mapa de camadas do OOPA

| Camada | Responsabilidade | Onde está no repositório |
|---|---|---|
| Apresentação | Telas, navegação, composição da interface. | `src/app` (rotas, layouts, providers), `src/components`, `src/components/ui` |
| Utilitários de frontend | Funções puras reaproveitadas pela interface (formatação, validação de formulário etc.). | `src/lib` |
| Negócio + acesso a dados (fundidas pelo Convex) | Regras de cada domínio (validar, calcular, decidir) e leitura/escrita no banco, na mesma função. | `convex/dogs.ts`, `people.ts`, `occurrences.ts`, `adoptions.ts`, `notifications.ts`, `permissionTemplates.ts`, `users.ts`, `bairros.ts`, `occurrenceTypes.ts`, `audit.ts`, `ocr.ts`, `exports.ts`, `bootstrap.ts` |
| Utilitários de backend compartilhados | Autenticação, paginação, armazenamento e regras reaproveitadas entre domínios. | `convex/lib` (`auth.ts`, `pagination.ts`, `storage.ts`, `dogs.ts`) |
| Persistência | O banco de dados em si: onde os documentos ficam gravados. | Não é um arquivo do repositório — é gerenciado internamente pelo Convex; o schema (`convex/schema.ts`) só descreve seu formato. |

*Cada camada do sistema e os arquivos/pastas que a implementam.*

#### 1.3.3 O que o Convex funde, comparado a uma arquitetura em camadas clássica

Numa arquitetura em camadas (n-tier) tradicional — por exemplo, um backend Node/NestJS ou Java/Spring — a camada de negócio chama uma camada de acesso a dados (um repositório ou DAO), que por sua vez fala com o banco através de um driver ou ORM. Essa separação existe para que, se um dia o banco mudar (de Postgres para MySQL, por exemplo), só a camada de acesso a dados precise mudar — a lógica de negócio nem percebe.

No Convex isso não existe como uma peça separada e substituível: uma função como a que registra um cão em `dogs.ts` já lê e grava direto em `ctx.db`, que é o próprio banco do Convex. Não há um repositório no meio porque o banco é parte da própria plataforma — a camada de negócio e a de acesso a dados estão fundidas em uma única função.

- **Isso é um erro de arquitetura?** Não. É uma troca consciente, do mesmo tipo que qualquer equipe faz ao escolher um "backend-as-a-service" (Convex, Firebase, Supabase, AWS Amplify): abre-se mão de portabilidade e de uma camada de persistência intercambiável em troca de muito menos infraestrutura para escrever e manter, tipagem ponta a ponta entre frontend e backend, e tempo real sem esforço extra. Para uma equipe pequena com prazo definido — o caso do RP4 —, essa costuma ser uma troca boa.
- **Qual é o custo real, então:** não é "falta de camadas" — o sistema tem camadas, como o mapa acima mostra. O custo real é o vendor lock-in: fica mais caro trocar de banco ou de provedor de backend depois, porque negócio e persistência estão coladas. Foi exatamente esse ponto que pesou na comparação Convex-versus-Postgres da seção 2.2 — e a conclusão ali foi que, no estágio atual do projeto, esse custo vale a pena pagar em troca da velocidade de entrega.

### 1.4 Modelo de dados

O schema (`convex/schema.ts`) define um único banco lógico, compartilhado por todo o sistema, sem qualquer coluna ou conceito de "organização" ou "tenant" em nenhuma tabela. As entidades principais são:

- `users` — conta de acesso ao sistema (nome, e-mail, telefone, permissões, se é veterinário, se recebe alertas de resgate). Estende a tabela padrão de usuários do Convex Auth.
- `user_invites` e `password_reset_tokens` — convite de acesso e redefinição de senha, cada um com token e expiração.
- `permission_templates` — perfis de permissão reutilizáveis (ex.: "Administrador ONG", "Voluntário de Campo").
- `dogs` e `dog_photos` — cadastro de animais e suas fotos.
- `people` — cadastro de pessoas (tutores, denunciantes, solicitantes), com CPF/RG.
- `bairros` — lista de referência de bairros da cidade atendida.
- `occurrence_types` e `occurrences` (com `occurrence_photos`) — tipos de ocorrência e o registro imutável de cada ocorrência.
- `person_dog_history` — histórico de vínculo entre pessoa e animal ao longo do tempo.
- `notifications`, `audit_logs` e `ocr_logs` — notificações internas, trilha de auditoria e log técnico de leituras de OCR.

Praticamente todo índice de busca do sistema é global: `email` e `by_active` em `users`; `by_microchip` em `dogs`; `by_cpf` e `by_rg` em `people`; `by_created_at` em `audit_logs` e `ocr_logs`. Isso só é seguro hoje porque existe apenas uma ONG usando a base — um microchip, um CPF ou um e-mail são únicos no sistema inteiro porque o sistema inteiro pertence a uma única organização.

- **Por que está assim:** sem a exigência de multi-tenant, adicionar uma coluna de organização em cada tabela seria complexidade especulativa (violaria o princípio YAGNI — "You Aren't Gonna Need It" — citado implicitamente na própria decisão de arquitetura). Isso também é coerente com o que foi fechado com o cliente: o requisito não-funcional RNF06 da priorização deste projeto ("Suporte a uma única ONG e cidade — sem multi-tenant") foi classificado como Won't have por decisão explícita, não por esquecimento.

### 1.5 Autenticação

A autenticação usa o pacote `@convex-dev/auth` com o provedor de senha (Password). O cadastro por autoatendimento (signUp) é explicitamente bloqueado no código — só é possível entrar no sistema completando um convite (accept-invite) que já existe como registro em `users` com `ativo: false` até a ativação. O fluxo de criação de conta (`createOrUpdateUser` em `convex/auth.ts`) busca o usuário convidado pelo e-mail e ativa a conta; não existe caminho de auto-registro. O primeiro administrador do sistema é criado por um script de bootstrap (`convex/bootstrap.ts`) que lê variáveis de ambiente (`BOOTSTRAP_ADMIN_EMAIL`/`BOOTSTRAP_ADMIN_PASSWORD`) e cria uma única conta administradora.

- **Por que está assim:** acesso somente por convite, controlado pela própria ONG, foi um requisito definido com o cliente desde o brief inicial — reduz superfície de ataque e garante que só pessoas autorizadas pela ONG entrem no sistema. O bootstrap de um único admin fixo faz sentido quando existe apenas uma organização para inicializar.

### 1.6 Autorização e permissões

O controle de acesso é granular e modular, definido em `convex/permissions.ts`: existe um catálogo fechado de permissões (`PERMISSION_CATALOG`, ex.: `dogs.edit`, `occurrences.create_legal`, `users.manage_permissions`), agrupadas em módulos de UI (`UI_MODULES`: dogs, people, occurrences, adoptions, team, settings, system) e em quatro níveis por módulo (none/read/write/manage). Um usuário carrega um array de `permissions` diretamente no seu próprio documento em `users`; templates de permissão (`permission_templates`) só existem para facilitar a atribuição em lote, sem afetar a checagem em si. A validação acontece sempre no backend: funções como `requirePermission` e `requireAnyPermission` (`convex/lib/auth.ts`) são chamadas no início de cada query/mutation sensível, lançando um erro `forbidden` quando a permissão não está presente — a interface pode esconder botões, mas quem garante a regra é sempre o Convex.

- **Por que está assim:** o princípio "toda regra de permissão deve ser validada no backend" (`docs/sistema/architecture.md`) existe porque controles só na interface são triviais de contornar. O modelo é hoje inteiramente global: uma permissão vale para o sistema inteiro, porque o sistema inteiro pertence a uma única ONG — não existe (nem precisa existir, hoje) o conceito de "permissão dentro da organização X".

### 1.7 Frontend e rotas

O roteamento (`src/app/routes.tsx`, react-router-dom) define uma árvore única e fixa de rotas: um layout de autenticação (login, redefinição de senha, aceitar convite) e um layout autenticado (dashboard, animais, pessoas, adoções, devoluções, equipe, configurações, auditoria, notificações, perfil). Não existe nenhum segmento de organização na URL, nem tela de "escolher ONG" após o login, porque só existe uma ONG possível.

- **Por que está assim:** com uma única organização, qualquer seleção de contexto seria redundante — o usuário autenticado já está, por definição, dentro da única organização que existe.

### 1.8 Síntese: por que a arquitetura é single-tenant hoje

Reunindo os pontos acima, a arquitetura atual do OOPA é single-tenant por decisão consciente e documentada, sustentada por três motivos concretos:

- **1. Escopo fechado com o cliente real:** a ONG OPAA é a única organização usuária do sistema nesta fase do projeto; o requisito de suportar múltiplas ONGs nunca existiu no brief nem nos ajustes formais recebidos.
- **2. Simplicidade proporcional ao problema (YAGNI):** adicionar isolamento entre organizações — coluna extra em toda tabela, índice composto em toda consulta, validação de escopo em toda função — é complexidade real que só se paga quando o requisito existe de fato.
- **3. Contexto acadêmico com prazo definido (RP4):** o projeto está sendo entregue em fases (0 a 11 concluídas, 12 em diante em andamento) com escopo negociado explicitamente para caber no tempo disponível; multi-tenant e conformidade formal com a LGPD foram os dois itens explicitamente classificados como Won't have na priorização de requisitos atual.

---

## Parte 2 — Proposta de evolução para multi-tenant

Esta seção propõe o que seria necessário mudar para o OOPA passar a atender mais de uma ONG (e mais de uma cidade) na mesma instalação do sistema, mantendo os dados de cada organização isolados entre si. É uma proposta de arquitetura — nada aqui foi implementado nem altera o código ou a documentação atual do repositório; `docs/sistema/architecture.md` continua refletindo o estado hoje.

### 2.1 O que "multi-tenant" significa neste contexto

Multi-tenant, aqui, significa: várias ONGs (cada uma com sua própria cidade, bairros, equipe, animais, pessoas e ocorrências) usando a mesma aplicação e o mesmo banco de dados, sem que uma organização consiga ver, buscar ou modificar dados de outra. Isso reverte diretamente a decisão registrada em `docs/sistema/architecture.md` ("não desenhar multi-tenant até existir requisito real") e o requisito RNF06 da priorização atual (hoje Won't have) — ou seja, é uma mudança de escopo do produto, não apenas um ajuste técnico pontual.

### 2.2 Antes de tudo: continuar com o Convex, ou trocar de stack?

Essa é a pergunta certa a se fazer antes de desenhar qualquer coisa, e a resposta não deveria ser "o que dá menos trabalho" — deveria ser "o que é melhor para o projeto", considerando o que já existe, o que está em jogo (um sistema real, em uso pela OPAA) e o prazo do RP4. Esta seção compara as duas alternativas de forma honesta antes de recomendar um caminho.

#### 2.2.1 A alternativa: banco relacional com RLS nativa (Postgres/Supabase)

A principal razão para se cogitar sair do Convex é técnica e real: o Convex não tem um equivalente nativo ao Row-Level Security (RLS) do PostgreSQL — um mecanismo em que o próprio banco de dados aplica a política de isolamento em toda consulta, mesmo que o código da aplicação tenha um bug ou esqueça um filtro. O Postgres tem RLS há mais de dez anos, testado em produção por um número muito grande de produtos SaaS multi-tenant; o Supabase (Postgres gerenciado com auth, storage e realtime prontos, o concorrente mais próximo do Convex nesse quesito) expõe RLS como a forma recomendada de isolar tenants. Isso é uma camada de segurança a mais — defesa em profundidade no próprio banco, não só na aplicação.

#### 2.2.2 O Convex tem um padrão nativo para isso, e não é RLS manual

A pesquisa para este documento mostrou algo que muda a análise em relação à primeira versão: o Convex tem, sim, uma resposta oficial e madura para multi-tenant, e ela não depende de "lembrar de chamar uma função de checagem" em cada query. O pacote oficial `convex-helpers` expõe dois mecanismos que se complementam:

- **customQuery / customMutation —** criam uma versão personalizada de query/mutation que já injeta, antes de qualquer código de negócio rodar, a organização do usuário autenticado no contexto (`ctx.org`) e valida a permissão de acesso a ela. A documentação oficial do Convex (stack.convex.dev/authorization) descreve exatamente esse padrão para aplicações "por time/organização": uma função como `teamMemberMutation` recebe um `teamId`, confirma que o usuário é membro ativo daquele time e só então expõe o contexto autorizado ao handler — o desenvolvedor literalmente não tem como escrever uma mutation "por time" sem passar por essa validação, porque o tipo TypeScript da função exige o contexto autorizado.
- **wrapDatabaseReader / wrapDatabaseWriter (o "RLS do Convex") —** um segundo pacote de `convex-helpers` permite definir regras de leitura/escrita/inserção por tabela uma única vez e envolver o `db` nessas regras; toda vez que o código chama `db.get()`, `db.query()`, `db.patch()` ou `db.insert()` através desse wrapper, a regra é checada automaticamente, sem exigir uma chamada explícita em cada função. Isso é, na prática, um RLS de aplicação: mais próximo do banco do que uma checagem solta em cada handler, ainda que não seja o mesmo mecanismo do Postgres.

Existe até um pacote de terceiros dedicado inteiramente a isso (`convex-tenants`), e exemplos de produtos reais construídos sobre Convex com múltiplas organizações/workspaces e cobrança por tenant — ou seja, esse não é um caminho improvisado, é um padrão usado em produção por outros projetos.

#### 2.2.3 Comparando as duas opções de forma direta

| Critério | Ficar no Convex (customFunctions + RLS de aplicação) | Migrar para Postgres/Supabase (RLS nativa) |
|---|---|---|
| Onde o isolamento é garantido | No código da aplicação: funções customizadas (customQuery/customMutation) + wrapDatabaseReader/Writer, reforçadas por tipos TypeScript. | No próprio banco (RLS): a política vale mesmo que a aplicação tenha um bug ou esqueça um filtro. |
| Maturidade do padrão para este caso | Documentado oficialmente pelo Convex para apps "por time/organização"; existe pacote de terceiros dedicado (convex-tenants). Ainda exige disciplina para sempre usar o builder correto em vez do cliente de banco cru. | Row-level security é recurso nativo do PostgreSQL há mais de uma década, testado em larga escala por produtos SaaS multi-tenant. |
| Custo de adotar a partir de agora | Incremental: muda como queries/mutations são escritas; banco, auth, storage e tempo real continuam os mesmos. | Reescrita completa do backend: schema em SQL, novo provedor de autenticação, novo armazenamento de arquivos, perda do tempo real "de graça" do Convex, suíte de testes refeita do zero. |
| Risco para o cronograma (RP4) e para a ONG OPAA | Baixo: o sistema já em uso continua funcionando durante toda a migração incremental (seção 2.6). | Alto: o sistema para de evoluir (ou roda duas versões em paralelo) até a reescrita terminar — meses de trabalho sem entregar valor novo à ONG. |
| Onde brilha | Quando já existe um sistema funcionando e testado sobre Convex, como é o caso do OOPA hoje. | Quando o projeto está começando do zero e a defesa em profundidade no próprio banco pesa mais que a velocidade de entrega. |

*Comparação entre manter o Convex com os mecanismos de isolamento descritos em 2.2.2 e migrar para um banco relacional com RLS nativa.*

#### 2.2.4 Recomendação

A recomendação deste documento é permanecer no Convex, adotando o padrão customQuery/customMutation + wrapDatabaseReader/Writer descrito em 2.2.2 como o mecanismo de isolamento — e não porque seja o caminho mais fácil, mas porque, olhando os quatro critérios da tabela acima em conjunto, ele é o que melhor serve ao projeto real que existe hoje:

- **1. O sistema já existe e já está em uso:** 11 fases foram entregues e testadas sobre Convex, com um cliente real (a OPAA) recebendo valor agora. Uma migração de stack jogaria fora esse trabalho testado e pausaria a evolução do sistema por um tempo longo — um custo concreto, não hipotético.
- **2. A lacuna de segurança que motivaria a troca tem uma resposta oficial dentro do próprio Convex:** o receio de "esquecer um filtro em uma query" — o principal argumento a favor do RLS nativo do Postgres — é endereçado pelo padrão de customFunctions: o TypeScript literalmente não compila um handler "por organização" que não passe pelo contexto autorizado, o que é uma garantia estrutural bem mais forte do que uma convenção que depende de disciplina da equipe.
- **3. RLS nativa é uma vantagem real do Postgres, mas não é gratuita:** ela normalmente exige aprender e manter políticas SQL (`CREATE POLICY`) por tabela, o que também é código que pode ter bugs — troca uma disciplina (lembrar de escopar no TypeScript) por outra (escrever e testar política SQL corretamente), sem eliminar a necessidade de testes de isolamento em nenhum dos dois casos.
- **4. Isso não fecha a porta definitivamente:** se o sistema crescer muito além do escopo atual (muitas ONGs, exigências de compliance mais rígidas, uma equipe maior), reavaliar Postgres/Supabase nesse momento futuro é razoável — mas decidir isso hoje, para o RP4 e para o estágio atual da parceria com a OPAA, adicionaria risco de cronograma sem um ganho de segurança que já não seja alcançável dentro do Convex.

O restante desta Parte 2 já assume essa recomendação: as mudanças de arquitetura descritas a seguir usam o padrão de customFunctions do Convex como o guard central de organização, no lugar de uma função de checagem manual solta em cada query.

### 2.3 Mudanças na arquitetura (foco principal)

#### 2.3.1 Nova entidade organizations

Uma nova tabela `organizations` passa a ser a raiz de todo o resto do sistema: nome da ONG, cidade, um identificador amigável (slug, útil se o roteamento for por subdomínio), dados de contato institucional e um campo ativo. Toda ONG que hoje é "a" organização implícita do sistema passa a ser um registro nesta tabela.

#### 2.3.2 organization_id em cada tabela de domínio

A mudança de schema mais ampla é adicionar `organization_id` (referência a `organizations`) em quase toda tabela hoje definida em `convex/schema.ts`, e reescrever os índices existentes para começar por esse campo — sem isso, uma consulta continuaria varrendo registros de todas as ONGs e filtrando depois, o que é lento e arriscado (basta esquecer o filtro uma vez para vazar dados entre organizações).

| Tabela | Situação hoje | O que muda |
|---|---|---|
| organizations (nova) | Não existe | Tabela raiz do tenant: nome, cidade, slug, ativo. Toda outra tabela passa a referenciá-la. |
| users | Índice único global "email" | Ganha organization_id. Índice "email" único global precisa virar composto (organization_id, email) ou uma tabela de vínculo separada, se um mesmo e-mail puder atuar em mais de uma ONG. |
| user_invites | Sem escopo | Ganha organization_id; o convite passa a existir dentro de uma organização específica. |
| permission_templates | 5 templates globais (seed único) | Ganha organization_id; cada ONG define e customiza os próprios perfis de permissão. |
| dogs | Índice "by_microchip" global | Ganha organization_id; índices de busca (microchip, status) passam a ser compostos (organization_id, campo). |
| people | Índices "by_cpf" e "by_rg" globais | Ganha organization_id; mesmo CPF poderia, em tese, existir em ONGs diferentes (pessoa cadastrada em duas cidades). |
| bairros | Lista global única | Ganha organization_id; bairros são específicos da cidade de cada ONG. |
| occurrence_types | Catálogo global único | Ganha organization_id; cada ONG pode ter categorias e gravidades próprias. |
| occurrences | Índices by_dog/by_pessoa/by_type/by_gravity/by_bairro/by_date, todos globais | Ganha organization_id; todo índice de listagem precisa incluí-lo como primeiro campo para não escanear a base inteira. |
| notifications | Escopada só por user_id | Indiretamente segura hoje (usuário já pertence a 1 ONG), mas precisa de auditoria extra se existir usuário cross-tenant (suporte). |
| audit_logs | Índice único global "by_created_at" | Ganha organization_id; log de auditoria de uma ONG nunca pode ficar visível para outra. |
| ocr_logs | Índice único global "by_created_at" | Ganha organization_id, por consistência, ainda que seja um log técnico de baixo risco. |

*Impacto da mudança para multi-tenant, tabela a tabela (convex/schema.ts).*

#### 2.3.3 Autenticação e vínculo usuário–organização

Hoje um usuário simplesmente existe; em um sistema multi-tenant ele precisa pertencer a uma organização (ou, se for permitido colaborar com mais de uma ONG, existir uma tabela de vínculo separada usuário–organização, em vez de um campo único). O fluxo de convite (`user_invites`) e o de criação de conta (`createOrUpdateUser`, em `convex/auth.ts`) precisam passar a resolver a organização do convite antes de ativar a conta — hoje esse fluxo não tem noção de organização nenhuma. O bootstrap do primeiro administrador (`convex/bootstrap.ts`), que hoje cria um único admin fixo, precisa virar um fluxo de "provisionar organização + primeiro administrador dela", repetível para cada nova ONG.

#### 2.3.4 Autorização: escopo de organização como parte do contrato de cada função

O sistema de permissões (`convex/permissions.ts`) continua necessário exatamente como está — módulos, níveis, templates — mas passa a responder apenas "o que o usuário pode fazer", nunca "onde ele pode fazer". Seguindo a recomendação de 2.2.4, o "onde" passa a ser resolvido por uma camada de customQuery/customMutation (construída com `convex-helpers`): toda query e mutation de domínio deixa de ser escrita com query/mutation puros do Convex e passa a usar um builder `orgQuery`/`orgMutation`, que já resolve e injeta a organização do usuário autenticado no contexto antes do handler rodar, ao lado de `wrapDatabaseReader`/`Writer` para que leituras e escritas por `_id` sejam automaticamente filtradas pela organização certa.

- **Diferença em relação a um guard manual:** hoje `getCurrentUser` e `requirePermission` (`convex/lib/auth.ts`) não verificam organização nenhuma porque não existe outra para verificar. A proposta não é adicionar uma chamada `requireSameOrganization()` que alguém pode esquecer de fazer — é trocar a própria assinatura das funções de domínio, de forma que escrever uma query "fora" do contexto de organização deixe de compilar. Isso reduz o principal risco de um sistema multi-tenant (esquecer o filtro em uma função nova) de "depende de disciplina da equipe" para "depende do compilador".

#### 2.3.5 Índices e consultas de listagem

Toda consulta de listagem hoje escrita como `ctx.db.query("dogs").withIndex("by_status", ...)` precisa passar a filtrar primeiro por organização: `withIndex("by_organization_and_status", (q) => q.eq("organization_id", org._id).eq("status_atual", status))`. Isso vale para toda consulta em `dogs.ts`, `people.ts`, `occurrences.ts`, `notifications.ts`, `audit.ts` e demais arquivos de domínio em `convex/` — é uma mudança pequena por arquivo, mas espalhada por praticamente todo o backend.

#### 2.3.6 Armazenamento de arquivos

Fotos de animais e de ocorrências (`dog_photos`, `occurrence_photos`) já são indiretamente escopadas hoje, porque cada foto referencia um `dog_id` ou `occurrence_id` que passaria a pertencer a uma organização. O ponto de atenção é a emissão de URLs assinadas de leitura/upload (`convex/lib/storage.ts` e a integração futura com Cloudflare R2, prevista em `docs/sistema/architecture.md`): a função que gera essas URLs precisa validar a organização do recurso antes de assinar, para que um link não vaze acesso a um arquivo de outra ONG.

#### 2.3.7 Auditoria

`audit_logs` precisa ganhar `organization_id` e o índice `by_created_at` precisa virar composto (organization_id, created_at) — hoje a trilha de auditoria é uma lista única e global; em um sistema multi-tenant, a auditoria de uma ONG jamais pode ser visível para outra, nem mesmo agregada.

#### 2.3.8 Frontend e roteamento

As rotas atuais (`src/app/routes.tsx`) não têm nenhum segmento de organização. Existem três caminhos possíveis, com complexidade e custo diferentes:

- **Subdomínio por ONG (ex.: opaa.oopa.app):** mais claro para o usuário e mais fácil de isolar sessão por organização, mas exige configuração de DNS/certificado por tenant.
- **Prefixo de rota (ex.: /org/opaa/dogs):** mais simples de implementar sobre a estrutura de rotas atual, sem depender de infraestrutura de DNS.
- **Seleção implícita pós-login:** se cada usuário pertencer a uma única organização (o caso mais simples), a própria sessão já resolve a organização, sem precisar de nada na URL — só é insuficiente se algum usuário precisar alternar entre ONGs.

A recomendação, para manter a complexidade proporcional ao que foi decidido em 2.3.3, é começar pela seleção implícita (um usuário pertence a uma organização) e só evoluir para prefixo de rota ou subdomínio se surgir a necessidade real de um usuário atuar em mais de uma ONG — o mesmo princípio de simplicidade que já orienta o projeto hoje.

#### 2.3.9 Testes

A suíte atual (`dogs.test.ts`, `people.test.ts`, `occurrences.test.ts`, `permissions.test.ts`, entre outros) testa regras de negócio e permissões, mas não tem nenhum conceito de organização para testar. O caso de teste mais importante a introduzir é o de isolamento: criar duas organizações de teste e garantir, para cada query e mutation sensível, que um usuário da organização A nunca consegue ler, listar ou alterar um registro da organização B — esse conjunto de testes passa a ser tão crítico quanto os testes de permissão existentes, mesmo com o reforço do compilador descrito em 2.3.4.

### 2.4 Mudanças gerais, além da arquitetura

Fora do núcleo técnico descrito acima, virar multi-tenant também implica mudanças de produto e processo — descritas aqui de forma mais breve, já que o pedido é focar principalmente na arquitetura:

- **Onboarding de novas ONGs:** hoje não existe nenhum fluxo de "cadastrar uma nova organização" — seria preciso decidir se isso é feito manualmente (equipe técnica cria a ONG) ou por um fluxo de autoatendimento com aprovação.
- **Configurações que hoje são globais viram configuráveis por ONG:** bairros, tipos de ocorrência e templates de permissão são catálogos únicos hoje; cada ONG passaria a definir os seus próprios, o que também é trabalho de interface (telas de configuração já existentes precisam aceitar que os dados variam por organização).
- **Papel de suporte cross-tenant:** para dar suporte técnico a várias ONGs ao mesmo tempo, alguém da equipe do sistema (não da ONG) provavelmente precisa enxergar mais de uma organização — isso exige um papel especial, auditado separadamente, e não deve ser confundido com o Administrador ONG de hoje.
- **LGPD formal:** hoje é Won't have (RNF07 na priorização atual) porque existe apenas um controlador de dados (a OPAA). Com múltiplas ONGs na mesma base, cada uma é controladora dos seus próprios dados perante a LGPD, e isso tende a tornar a conformidade formal um requisito real, não mais opcional.
- **Identidade visual e branding por tenant:** se o sistema passar a atender ONGs além da OPAA como produto, pode fazer sentido permitir nome/logo próprios por organização — hoje a identidade visual ("Caramelo", DESIGN.md) é única e fixa.
- **Modelo de custo/plano:** caso o sistema deixe de ser um projeto para uma única ONG parceira e passe a atender várias como produto, surge a necessidade de decidir como cada organização é cobrada ou patrocinada — está fora do escopo técnico, mas é uma decisão de produto que a arquitetura escolhida em 2.2 e 2.3 não resolve sozinha.

### 2.5 Estratégia de migração incremental

A migração não precisa (nem deve) ser feita de uma vez. Uma ordem segura, que mantém o sistema funcionando para a OPAA durante toda a transição, é:

| Etapa | Descrição |
|---|---|
| 1 | Criar a tabela organizations e um registro para a ONG OPAA (tenant "default"). |
| 2 | Adicionar organization_id opcional em todas as tabelas de domínio; preencher (backfill) todos os registros existentes apontando para o tenant "default". |
| 3 | Criar os novos índices compostos (organization_id + campo) ao lado dos antigos, sem removê-los ainda. |
| 4 | Adaptar getCurrentUser/requirePermission (convex/lib/auth.ts) para carregar e expor a organização do usuário autenticado. |
| 5 | Criar um guard central de organização (ex.: requireSameOrganization) e aplicá-lo em toda query/mutation que lê ou grava um documento por _id. |
| 6 | Reescrever as queries de listagem para usar os índices compostos e, só então, tornar organization_id obrigatório no schema. |
| 7 | Adaptar convites (user_invites) e bootstrap.ts para provisionar organização + primeiro administrador. |
| 8 | Adaptar o frontend e as rotas para refletir a organização atual (subdomínio, prefixo de rota ou seleção implícita). |
| 9 | Reescrever a suíte de testes (dogs.test.ts, people.test.ts, occurrences.test.ts etc.) cobrindo isolamento entre organizações como caso crítico. |
| 10 | Remover os índices globais antigos só depois de confirmar que nenhuma query ainda depende deles. |

### 2.6 Riscos e trade-offs

- **Vazamento de dados entre organizações:** continua sendo o risco central de qualquer sistema multi-tenant. O padrão de customFunctions descrito em 2.2.2/2.3.4 reduz drasticamente esse risco (o compilador impede usar uma query fora do contexto autorizado), mas não o elimina sozinho — os testes de isolamento (2.3.9) continuam sendo não-negociáveis, no mesmo nível dos testes de permissão hoje.
- **Aumento de complexidade permanente:** toda função nova, dali em diante, precisa ser escrita usando o builder orgQuery/orgMutation em vez do query/mutation puro do Convex — uma convenção nova para a equipe aprender, ainda que reforçada pelo compilador.
- **Custo de reescrever índices e queries existentes:** praticamente todo arquivo de domínio em `convex/` (dogs.ts, people.ts, occurrences.ts, notifications.ts, audit.ts, permissionTemplates.ts, bairros.ts, occurrenceTypes.ts) precisa de revisão, mesmo sem mudar a regra de negócio em si.
- **Decisão de produto antes da decisão técnica:** a estratégia de roteamento (2.3.8), o modelo de vínculo usuário–organização (um-para-um ou um-para-muitos) e o fluxo de onboarding (2.4) precisam ser decididos com a ONG/orientador antes da implementação — são decisões que mudam o desenho técnico, não só a interface.

Em resumo: tecnicamente viável dentro da arquitetura atual do Convex, sem precisar migrar de stack — mas ainda assim uma mudança que atravessa o sistema inteiro, não um módulo isolado, porque o isolamento entre organizações precisa valer em cada tabela, em cada índice e em cada query, sem exceção.

### 2.7 Resumo comparativo: como está hoje x como fica com multi-tenant

Depois de todo o detalhamento acima, vale reunir num só lugar o que de fato muda. Em uma frase: a arquitetura em si não é substituída — o Convex continua sendo a única camada de backend, o frontend continua sendo a mesma SPA React, o sistema de permissões continua com a mesma estrutura de módulos e níveis, e as ferramentas de teste são as mesmas. O que muda é que o schema, os índices, a autorização e alguns fluxos específicos (convite, bootstrap, emissão de URL assinada, auditoria) passam a carregar e respeitar uma organização — é uma mudança horizontal, que atravessa quase todo arquivo do backend em pequenas doses, e não uma reescrita vertical de uma camada inteira.

| Aspecto | Hoje (single-tenant) | Com multi-tenant |
|---|---|---|
| Escopo do produto | Uma ONG, em uma cidade. | Múltiplas ONGs, cada uma com sua própria cidade. |
| Infraestrutura / deployment | Um projeto Convex único. | Continua um único projeto Convex — não vira um deployment por ONG. |
| Frontend, design system e testes | Vite + React + TypeScript, shadcn/ui, Vitest, Playwright. | Sem mudança nenhuma. |
| Schema (convex/schema.ts) | Tabelas atuais, sem nenhum conceito de organização. | Ganha a tabela organizations; quase toda tabela ganha organization_id (ver tabela da seção 2.3.2). |
| Índices de busca | Globais: by_microchip, by_cpf, by_rg, by_created_at etc. | Compostos por organização: (organization_id + campo). |
| Sistema de permissões (convex/permissions.ts) | Módulos e níveis (none/read/write/manage), catálogo fechado. | Sem mudança na estrutura — continua respondendo só "o que" o usuário pode fazer, nunca "onde". |
| Isolamento entre contas | Implícito: só existe uma ONG, então não há o que isolar. | Explícito: camada de customQuery/customMutation + wrapDatabaseReader/Writer (seção 2.3.4). |
| Autenticação (convex/auth.ts) | Só por convite; um único fluxo fixo. | Continua só por convite; o convite passa a pertencer a uma organização específica. |
| Bootstrap do administrador (bootstrap.ts) | Cria um único admin fixo. | Vira "provisionar organização + primeiro admin dela", repetível por ONG. |
| Rotas do frontend | Fixas, sem seleção de organização. | Sessão resolve a organização automaticamente (seleção implícita — seção 2.3.8). |
| Storage de fotos/arquivos | URL assinada emitida sem checagem extra. | Emissão da URL assinada passa a validar a organização do recurso antes de assinar. |
| Auditoria (audit_logs) | Uma lista única e global. | Uma trilha de auditoria por organização, nunca visível entre ONGs. |
| Testes automatizados | Cobrem regras de negócio e permissões. | Ganham um conjunto novo e crítico: testes de isolamento entre organizações. |
| Identidade visual / branding | Única e fixa ("Caramelo", DESIGN.md). | Pode continuar única, ou virar configurável por ONG — decisão de produto, não obrigatória (seção 2.4). |

*Comparação lado a lado entre o estado atual do sistema e o estado proposto com suporte a múltiplas ONGs.*

- **O que fica igual:** a plataforma (Convex), a stack de frontend, o design system, as ferramentas de qualidade (Vitest/Playwright/ESLint), a estrutura do sistema de permissões e o modelo de um único deployment.
- **O que muda:** o schema ganha uma tabela e uma coluna nova em quase toda tabela existente, os índices viram compostos, surge uma camada nova de autorização por organização, e um punhado de fluxos específicos (convite, bootstrap, storage, auditoria, rotas) passam a ser conscientes de qual organização estão servindo.

### 2.8 Fontes consultadas para a recomendação de 2.2

- Convex Developer Hub — Best Practices (docs.convex.dev/understanding/best-practices).
- Convex Stack — "Row Level Security" (stack.convex.dev/row-level-security).
- Convex Stack — "Authorization Best Practices and Implementation Guide" (stack.convex.dev/authorization), com o padrão de customFunctions por time/organização.
- Repositório get-convex/convex-helpers — módulos customFunctions e server/rowLevelSecurity.ts (github.com/get-convex/convex-helpers).

# 10. Decisões de arquitetura

*ADR 0001: Pietro. ADR 0002: Maria. Fonte: `docs/adr/`. A seção 10.3 é síntese dos logs de decisão.*

## 10.1 ADR 0001 — Isolamento entre ONGs no Convex, em duas camadas

**Data:** 01/09/2026\
**Status:** aceita\
**Contexto da decisão:** sessão de *grill* de 01/09/2026 —
`docs/logs/2026-09-01-grill-multi-tenant.md`, D10

---

### Contexto

O OOPA foi construído deliberadamente single-tenant: `docs/sistema/architecture.md`
registra *"uma ONG e uma cidade; não desenhar multi-tenant até existir requisito
real"*. O requisito passou a existir, e o trabalho de RP IV é implementá-lo.

Isso muda a natureza da autorização no sistema. Hoje "validar permissão no
backend" é boa prática: só existe uma ONG, então não há o que isolar, e um filtro
esquecido é no máximo um bug de listagem. Com várias ONGs na mesma base, **o
backend passa a ser a única fronteira de segurança entre organizações** — um
filtro esquecido vira vazamento de dados entre clientes.

O sistema tem 66 arquivos em `convex/` e 110 pontos que resolvem o usuário
autenticado. Toda listagem, toda abertura de ficha por id e toda escrita precisa
respeitar a ONG, sem exceção.

O Convex **não** tem equivalente nativo ao Row-Level Security do PostgreSQL, em
que o próprio banco aplica a política mesmo se a aplicação errar.

### Decisão

**Permanecer no Convex** e implementar o isolamento em **duas camadas**, ambas do
pacote oficial `convex-helpers`:

1. **`orgQuery` / `orgMutation`** (`customQuery`/`customMutation`) — resolvem a
   ONG ativa a partir do vínculo do usuário autenticado e injetam `ctx.org`,
   `ctx.user` e `ctx.membership` **antes** do handler rodar.
2. **`wrapDatabaseReader` / `wrapDatabaseWriter`** — regra de acesso por tabela,
   definida uma única vez e checada a cada `db.get`, `db.query`, `db.patch` e
   `db.insert`.

**Regra de código:** nenhum arquivo de domínio importa `query`/`mutation` puros
do Convex. As exceções são explícitas e poucas: autenticação, portal público
(resolve a ONG pelo slug da rota) e console do administrador da plataforma. Uma
regra de ESLint impede o import direto — é mais barato que confiar em code review.

### Alternativas consideradas

**Migrar para Postgres/Supabase, com RLS nativa.** É a única alternativa que
coloca a política de isolamento dentro do banco, valendo mesmo com bug na
aplicação — defesa em profundidade real, e recurso testado há mais de uma década
em produtos SaaS multi-tenant. Recusada porque o custo é uma reescrita completa do
backend: schema em SQL, outro provedor de autenticação, outro armazenamento de
arquivos, perda do tempo real que hoje vem de graça, e a suíte de testes refeita —
enquanto o sistema, que já está em uso pela OPAA com 11 fases entregues, pararia
de evoluir. E RLS não é gratuita: troca a disciplina de escopar no TypeScript pela
de escrever e testar política SQL corretamente, sem dispensar os testes de
isolamento em nenhum dos dois casos.

**Só os builders `orgQuery`/`orgMutation`.** Menos código de infraestrutura, mas
o acesso por `_id` volta a depender de disciplina — e abrir ficha por id é o
padrão de quase toda tela do sistema.

**Só `wrapDatabaseReader`/`Writer`.** Cobre leitura e escrita sem builder novo,
mas nada obriga uma função nova a resolver a ONG: perde-se exatamente a garantia
do compilador usada como argumento para não migrar para Postgres.

**Um guard manual (`requireSameOrganization()`) chamado em cada função.**
Recusada por ser o modo de falha que se quer eliminar: funciona enquanto ninguém
esquece.

### Consequências

**Positivas**

- Escrever uma função de domínio sem contexto de ONG **não compila**. O principal
  risco de um sistema multi-tenant — esquecer o filtro numa função nova — deixa de
  depender de disciplina da equipe e passa a depender do compilador.
- As duas camadas cobrem vazamentos diferentes: o builder pega "esqueci de filtrar
  na listagem", o wrapper pega "recebi um `_id` de outra ONG e fiz `db.get` nele".
- Nada mais da stack muda: banco, autenticação, armazenamento, tempo real,
  frontend e ferramentas de teste seguem iguais.
- A porta para Postgres continua aberta, se um dia o volume de ONGs ou exigências
  de compliance justificarem.

**Negativas**

- Complexidade permanente: toda função nova, daqui em diante, usa o builder — uma
  convenção a mais para a equipe aprender.
- O isolamento vive na aplicação, não no banco. Um bug nas próprias regras do
  wrapper vaza dados, e nenhuma camada abaixo o pega.
- Os testes de isolamento continuam **não-negociáveis**, no mesmo nível dos testes
  de permissão: cada lane prova, sobre dado da ONG B, as **quatro formas** —
  **não lista, não abre, não altera e não revela**.
  - *Não revela* é a forma mais nova e a mais fácil de esquecer: a resposta para
    dado de outra ONG tem de ser **indistinguível** da resposta para dado que não
    existe. Busca por microchip que devolve "não encontrado" quando o animal está
    em outra ONG; erro de unicidade que denuncia um CPF alheio; contagem de
    resultado que não fecha com a lista — todos vazam sem entregar um único
    registro.
  - O limite dessa forma: ela protege **dado de domínio**, não a existência do
    tenant. O slug de uma ONG é público por desenho (é o link que ela distribui),
    então distinguir "slug inexistente" de "ONG suspensa" é decisão de produto, e
    não vazamento.
- Dependência nova (`convex-helpers`) no caminho crítico de segurança.

### Referências

- `docs/arquitetura-multi-tenant.md`, seções 2.2.1–2.2.4 e 2.3.4 — comparação
  completa entre Convex e Postgres/Supabase.
- Convex Stack — *Authorization Best Practices* (stack.convex.dev/authorization),
  padrão de customFunctions por time/organização.
- Convex Stack — *Row Level Security* (stack.convex.dev/row-level-security).
- `get-convex/convex-helpers` — módulos `customFunctions` e
  `server/rowLevelSecurity.ts`.

## 10.2 ADR 0002 — Evento da conta não entra na trilha de auditoria da ONG

**Data:** 28/09/2026\
**Status:** aceita\
**Contexto da decisão:** issue #76, achada na revisão do PR #75

---

### Contexto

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

### Decisão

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

### Alternativas consideradas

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

### Consequências

- A redefinição de senha deixa de ter registro de auditoria. Hoje isso já era
  verdade na prática para quem não tinha vínculo efetivo, e para quem tinha o
  registro caía numa ONG arbitrária.
- O critério "toda ação registrada carrega a organização em que ocorreu", da
  trilha por ONG (#43), passa a valer sem exceção: o que não tem organização não
  é registrado ali.
- Um teste em `convex/users.test.ts` trava a regra: com o seletor apontando para
  uma ONG sem relação com o evento, redefinir a senha não grava log em nenhuma.

### Referências

- Issue #76: redefinição de senha grava auditoria na ONG que o seletor apontar
- PR #75: seletor de ONG ativa (corrigiu o caso irmão, `auditInviteAccepted`)
- Issue #43: trilha de auditoria por ONG
- [ADR 0001](#adr-0001-isolamento-entre-ongs-no-convex-em-duas-camadas): isolamento entre ONGs

## 10.3 Síntese dos logs de decisão (D01–D32)

As decisões abaixo foram tomadas em quatro sessões registradas em
`OOPA-RPIV/docs/logs/`. A tabela traz o título de cada decisão; o raciocínio
completo, as alternativas recusadas e os riscos estão no log de origem.

**Sessão de 01/09/2026 — grill sobre o multi-tenant.** Começou por três
contradições entre os artefatos: a cardinalidade usuário ↔ ONG, o roteamento do
portal público e o diagrama de classes sem tenant.

| ID | Decisão |
|---|---|
| D01 | Escopo da etapa de código: apenas o multi-tenant (RNF06 passa a *Must*) |
| D02 | Um usuário pode ter vínculo com várias ONGs (`memberships`); a permissão mora no vínculo; seletor de ONG só para quem tem 2+ vínculos |
| D03 | Administrador da plataforma: conta sem vínculo, que só provisiona |
| D04 | Ciclo de vida da conta e do vínculo; convite com resposta idêntica para conta nova ou existente; vínculo pendente até o aceite |
| D05 | White label: logo, nome e cor de marca por ONG |
| D06 | Parceiro é conta com vínculo, não entidade |
| D07 | Portal público resolve a ONG pelo slug na rota (`/o/{slug}/denuncia`), e o slug é imutável |
| D08 | Cópia acadêmica: o schema já nasce multi-tenant, com base vazia e `organization_id` obrigatório |
| D09 | Catálogos por ONG, com semente no provisionamento; bairros nascem vazios |
| D10 | Isolamento em duas camadas: builders + RLS de aplicação (ver ADR 0001) |
| D11 | Tabelas fora do `organization_id`: `users`, `password_reset_tokens`, `ocr_logs` |
| D12 | Plano de trabalho: fundação, depois seis lanes verticais |

**Sessão de 02/09/2026 — corte do PRD #6 em issues.**

| ID | Decisão |
|---|---|
| D13 | Uma fatia é vertical por domínio, nunca por camada |
| D14 | Fatias pequenas: 52 issues, de um a três dias cada |
| D15 | Cada fatia carrega os próprios testes de isolamento |
| D16 | HITL (humano no circuito) só onde a máquina não fecha sozinha |
| D17 | A documentação corre em paralelo à fundação, e a #8 abre a fila |
| D18 | A fundação comporta duas pessoas depois da #16 |
| D19 | O que não virou issue |

Caminho crítico: #8 → #13 → #14 → #15 → #16 → #18 → seis lanes (1 auth, equipe e
vínculos; 2 plataforma e marca; 3 animais e pessoas; 4 ocorrências e adoções;
5 campo: portal, triagem, resgates e castração; 6 clínica e configuração).

**Sessão de 09/09/2026 — atribuição e a quarta forma do isolamento.**

| ID | Decisão |
|---|---|
| D20 | A equipe são seis, e a autoria do git diz quem é quem |
| D21 | Afinidade se mede pela autoria, não pela memória |
| D22 | Cada issue de documentação vai para quem escreveu o arquivo |
| D23 | Os diagramas de sequência ganham uma issue própria (#60) |
| D24 | A #8 já estava quase feita, e o escopo dela foi reescrito |
| D25 | Izabel e Milena trocaram de lane |
| D26 | O contrato de isolamento tem quatro formas: **não lista, não abre, não altera e não revela** |
| D27 | "Não revela" protege dado de domínio, não a existência da ONG: slug inexistente e ONG suspensa mostram erros distintos |

**Sessão de 05/10/2026 — superfície da casca na marca da ONG.**

| ID | Decisão |
|---|---|
| D28 | A superfície da casca (barra lateral, card escuro) entra na marca |
| D29 | A superfície tem cor própria: `cor_superficie` |
| D30 | Sem `cor_superficie`, a casca segue a cor de marca |
| D31 | `cor_superficie` sem matiz vira superfície neutra |
| D32 | Contraste igual ou maior que o do tema padrão, ajustando a luminosidade |

**Questão em aberto — Q01: transferência de animal entre ONGs.** O status
`transferido` existe no catálogo, mas a única transferência implementada é de
tutor para tutor. Três opções foram levantadas: não existir transferência entre
ONGs (a ONG de destino cadastra do zero); existir com aceite das duas ONGs,
levando o histórico; ou retirar o status do catálogo. Nenhuma bloqueia a fundação
nem as lanes; só afeta a lane 3 se a resposta for "existe".

**Questão menor — Q02 (09/09/2026).** Conferir se `Explicacao_Diagramas.md`, na
branch de diagramas do GBotelhoS, tinha conteúdo que não entrou no documento de
componentes e pacotes, antes de apagar a branch. A branch
`diagramas-componentes-pacotes` não existe mais no repositório remoto, e nenhum
log registra o resultado dessa conferência.

# 11. Implementação e verificação do isolamento

## 11.1 Como o trabalho foi conduzido

O PRD #6 (*"Multi-tenant: OOPA passa a atender várias ONGs"*) foi cortado em
issues verticais por domínio (D13–D15). Primeiro veio a **fundação**: a cópia do
código (#13), a tabela `organizations`, os vínculos, os builders e o contrato de
isolamento (até a #18). Depois, **seis lanes** em paralelo, uma por grupo de
domínios. Cada fatia trouxe os próprios testes de isolamento.

As issues e os PRs #1 a #129 (que dividem a mesma numeração) foram fechados e
mesclados em `develop` entre 30/08 e 19/10/2026. A
documentação de RP IV foi consolidada em `develop` pelo PR #63, que fechou a #8.

## 11.2 Como o isolamento ficou no código

A ADR 0001 foi implementada nas duas camadas que ela descreve, com uma
diferença de nome: a ADR fala em `ctx.org`, e o código injeta
`ctx.organization` e `ctx.organizationId`.

- **Camada 1 — builders.** `convex/lib/orgFunctions.ts` define `orgQuery` e
  `orgMutation`. Eles resolvem a sessão e injetam no contexto a ONG ativa, o
  usuário e o vínculo (`ctx.organization`, `ctx.organizationId`, `ctx.user`,
  `ctx.membership`). Uma regra de
  ESLint proíbe `query` e `mutation` puros. As exceções (autenticação, portal
  público e console da plataforma) ficam num inventário, conferido pelo teste
  `orgFunctions.inventory.test.ts`.
- **Camada 2 — RLS de aplicação.** `convex/lib/rowLevelSecurity.ts` envolve o
  leitor e o escritor do banco com uma regra por tabela. Mesmo que uma função
  esqueça um filtro, a linha de outra ONG não passa.
- **Contrato de isolamento.** `convex/isolationContract.ts` implementa as quatro
  formas (não lista, não abre, não altera, não revela). Antes de cada sonda
  contra a outra ONG, a mesma chamada sobre um recurso da **própria** ONG do
  ator tem de funcionar (controle positivo). Assim, uma sonda mal configurada,
  que falharia nos dois casos, não passa em vão.
- **13 suítes `*.isolation.test.ts`**, uma por área: adoptionFollowups,
  adoptions, appointments, dogs, occurrences, occurrenceTypes, people,
  permissionTemplates, platformAdmin, publicReports, rescues, storage e users.
- **Console da plataforma.** `convex/platform.ts` expõe `listOrganizations`,
  `createOrganization`, `suspendOrganization`, `reactivateOrganization`,
  `inviteFirstCoordinator` e `resendFirstCoordinatorInvite` (RF38), de uso
  exclusivo do administrador da plataforma.

## 11.3 Portão de qualidade

Nenhuma mudança é considerada concluída sem passar em `npm run quality`: lint,
typecheck, testes e build. É o mesmo portão do CI
(`.github/workflows/quality.yml`).

## 11.4 Situação dos requisitos

O panorama dos 47 requisitos está na seção 4.5.1: 44 concluídos, 1 em
andamento e 2 planejados. As ressalvas a essa contagem estão no item 6 da
seção 12.1.

# 12. Estado atual e pendências

Este capítulo registra as divergências encontradas ao consolidar os
documentos. O texto dos capítulos anteriores foi mantido como os autores o
escreveram. Situação das issues conferida no GitHub em 01/12/2026.

## 12.1 Documentos que ainda descrevem o desenho anterior

| # | Onde | Divergência | Issue |
|---|---|---|---|
| 1 | Casos de uso — UC02, UC08 e UC09 | O UC02 não menciona a resolução da ONG pelo slug da rota (D07). O UC08 ainda diz que um usuário pertence a exatamente uma ONG e bloqueia e-mail já vinculado a outra ONG, o que contradiz D02 e RF02. O UC09 não menciona slug, semente nem o fato de o administrador não ter acesso aos dados. | #9 (aberta) |
| 2 | Arquitetura multi-tenant — §2.3.3, §2.3.8, §2.5 | Recomenda vínculo 1:1 e seleção implícita de ONG, contra D02 (N:N) e D07 (slug). A §2.5 propõe migrar com *backfill* para um tenant "default", contra a base vazia de D08, e um guard manual `requireSameOrganization`, a alternativa rejeitada na ADR 0001. | #12 (aberta) |
| 3 | Componentes — texto e `.puml` | Afirma que `orgQuery`/`orgMutation` e a regra de ESLint "não existem", e que o seletor e o slug estão pendentes. Tudo isso já existe (capítulo 11). Cita `resolveDefaultMembership`, que foi removida. | #115 (aberta) |
| 4 | Pacotes | O documento apontava para `assets/diagrama-de-pacotes.png` e `.pdf`, que foram apagados. Neste documento, a imagem exibida é `assets/Diagrama de pacotes v2.png`, que ainda cita `requireSameOrganization` (alternativa rejeitada na ADR 0001) e "convex-helpers a adicionar". O texto da §2.4 descreve agrupamentos da versão anterior ("Operação" com `personDogHistory`, "Novos Módulos (Fase 12+)") que não aparecem na v2. | — |
| 5 | Diagrama de classes | A imagem não tem as classes Organização e Vínculo, e `Usuario` ainda carrega permissões e organização, embora a #10 esteja fechada. Usa "vínculo" para a relação pessoa ↔ animal, termo que o glossário reserva para conta ↔ ONG. | #10 (fechada) |
| 6 | Requisitos — MoSCoW | RF28, RF29, RF31, RF36 e RNF03 estão marcados como concluídos, mas as issues correspondentes seguem abertas. A #11 também segue aberta, embora o documento já traga RNF05 e RNF06 repriorizados. | #57, #59, #50, #53, #54, #77, #11 |
| 7 | Requisitos — numeração | Não existem RF13 nem RF39. A entrega de agosto (`OOPA_Documentacao_RP4.docx.pdf`, fora do repositório) usa outra numeração (RF01–RF40) e trazia RNF06 como *Won't*. | — |

## 12.2 Divergências entre artefatos

- **Atores divergentes entre caso de uso e sequência.** No UC05, o caso de uso
  tem o Veterinário como ator principal, e a sequência traz "Coordenador ou
  Veterinário". No UC07, o caso de uso lista três atores, e a sequência só o
  Voluntário.
- **Sequências sem o slug.** As imagens são de 09/09, anteriores ao fechamento
  da #60, e o UC02 não mostra a resolução da ONG pelo slug.
- **OCR.** A entrega de agosto cita OpenAI. O código e os demais documentos usam
  OCR.space.
- **README do repositório.** Fala em "UC01–UC10" (são 13), lista só dois logs e só
  a ADR 0001.

## 12.3 Lacunas

- Diagramas de sequência dos UC08–UC13 e dos fluxos multi-tenant (convite,
  seletor de ONG, provisionamento).
- Diagrama de classes com a raiz do tenant (Organização e Vínculo).
- Diagramas de implantação e de estados (situação do animal, denúncia,
  castração).
- Rastreabilidade entre requisitos, casos de uso e issues.
- Fonte editável dos diagramas do Astah (não há `.asta` no repositório). A única
  fonte textual é `docs/diagrama-de-componentes.puml`.
- A ADR 0003 está no PR #143, ainda aberto, fora de `develop`.

# 13. Fontes

| Artefato | Caminho em `OOPA-RPIV/` |
|---|---|
| Requisitos e priorização | `docs/requisitos-priorizacao.md` |
| Casos de uso | `docs/documentacao-casos-de-uso.md` |
| Diagrama de classes (§1–6) | `docs/documentacao-diagrama-de-classes.md` |
| Diagramas de sequência | `docs/diagrama-sequencia.md` |
| Componentes e pacotes (§1–2) | `docs/documentacao-diagramas-de-componentes-e-pacotes.md`, `docs/diagrama-de-componentes.puml` |
| Arquitetura multi-tenant | `docs/arquitetura-multi-tenant.md` |
| ADRs | `docs/adr/0001-isolamento-multi-tenant-no-convex.md`, `docs/adr/0002-evento-da-conta-fora-da-trilha-da-ong.md` |
| Logs de decisão | `docs/logs/2026-09-01-*.md`, `2026-09-02-*.md`, `2026-09-09-*.md`, `2026-10-05-*.md` |
| Documentos herdados do sistema | `docs/sistema/` (product brief, arquitetura, qualidade, ajustes do cliente, backlogs, checklist de deploy) |
| Produto e design | `PRODUCT.md`, `DESIGN.md` |
| Diagramas | `assets/` |
| Entrega de agosto (fora do repositório) | `OOPA_Documentacao_RP4.docx.pdf`, citado no item 7 da seção 12.1 e no OCR da seção 12.2 |
