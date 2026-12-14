# OOPA — Requisitos e Priorização

**Sistema de gestão para ONG de proteção animal · parceria com a ONG OPAA**
Documentação **RP4** · requisitos revisados com a transformação multi-tenant

---

## 1. Sobre este documento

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

## 2. Legendas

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

## 3. Requisitos funcionais

### 3.1 Acesso e permissões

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

### 3.2 Animais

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

### 3.3 Pessoas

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

### 3.4 Ocorrências e denúncias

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


### 3.5 Adoções e devoluções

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

### 3.6 Resgates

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

### 3.7 Castração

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

### 3.8 Atendimentos veterinários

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

### 3.9 Configurações, relatórios e navegação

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

### 3.10 Equipe, notificações e auditoria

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

### 3.11 Plataforma e organizações (multi-tenant)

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

## 4. Requisitos não funcionais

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

## 5. Leitura da priorização

### 5.1 Panorama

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

