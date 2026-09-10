# OOPA — Requisitos e Priorização

**Sistema de gestão para ONG de proteção animal · parceria com a ONG OPAA**
Documentação de RP4 · atualizada em 30/08/2026

---

## 1. Sobre este documento

Consolida os requisitos funcionais (RF) e não funcionais (RNF) do sistema OOPA,
com a priorização **MoSCoW** definida junto ao cliente e o **status real de
implementação**, conferido diretamente no código-fonte do repositório `oopa`.

**Origem dos requisitos:**

| Fonte | O que define |
|---|---|
| `docs/sistema/product-brief.md` (10/06/2026) | Escopo inicial levantado com a ONG |
| `docs/sistema/ajustes-cliente-modulos.md` (22/08/2026) | Lista formal de ajustes e módulos novos pedidos pelo cliente |
| `docs/sistema/implementation-backlog.md` | Fases 0–11 (núcleo), congeladas |
| `docs/sistema/implementation-backlog-v2.md` | Fases 12–27 (ajustes do cliente) |

**Critérios de priorização** (MoSCoW), na ordem em que foram aplicados:

1. **Pedido explícito e literal do cliente** nos documentos de levantamento.
2. **Posição na ordem sugerida de implementação** acordada com a ONG
   (`docs/sistema/ajustes-cliente-modulos.md`, seção 8), que reflete as dependências
   técnicas entre módulos.
3. **Pré-condição de outros requisitos** — por exemplo, a generalização de
   *tutor* para *pessoa* é *Must have* porque todo o restante do sistema
   referencia essa entidade.

**Método de verificação do status:** conferência estática contra
`convex/schema.ts`, as funções de `convex/`, as rotas em `src/app/routes.tsx`,
as páginas em `src/app/pages/` e o menu em `src/app/layouts/navigation.ts` —
não contra o texto dos commits nem contra o backlog.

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
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Backend, interface e autorização implementados e verificados no código.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 <strong>Em andamento</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Parcialmente implementado — a lacuna concreta está descrita na coluna de observação.</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ <strong>Planejado</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Especificado, ainda sem implementação.</td>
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
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF01</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Autenticação por e-mail e senha, com recuperação de senha</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Acesso</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/auth.ts</code>, <code>password_reset_tokens</code>, <code>RequestResetPage</code> / <code>ResetPasswordPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF02</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Convite de novos usuários por e-mail, com token de expiração</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Acesso</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>user_invites</code>, <code>convex/emails.ts</code> (Resend), <code>TeamInvitePage</code> / <code>AcceptInvitePage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF03</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Permissões granulares por módulo (nenhum / leitura / escrita / gestão)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Acesso</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/permissions.ts</code>, <code>users.permissions</code>, validação em toda mutation</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF04</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Templates de permissão reutilizáveis para perfis recorrentes</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Acesso</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>permission_templates</code>, <code>convex/permissionTemplates.ts</code>, <code>PermissionTemplatesPage</code></td>
    </tr>
  </tbody>
</table>

### 3.2 Animais

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF05</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro de animais (espécie, porte, saúde, foto, status)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Animais</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>dogs</code>, <code>dog_photos</code>, <code>DogFormPage</code> / <code>DogDetailPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF06</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Identificação de animal por número de microchip</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Animais</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Índice <code>by_microchip</code>, <code>IdentifyPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF07</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Leitura de microchip por câmera com OCR</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Animais</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/ocrRecognize.ts</code> (OpenAI), <code>ocr_logs</code>, confirmação manual na <code>IdentifyPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF08</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro de animal sem exigir microchip</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Animais</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>dogs.microchip</code> é <code>v.optional</code> no schema; formulário não exige o campo</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF09</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Status "comunitário" para animal de rua monitorado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Animais</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>dogStatusValidator</code> inclui <code>comunitario</code>; rótulo e cor em <code>src/lib/domain-colors.ts</code></td>
    </tr>
  </tbody>
</table>


### 3.3 Pessoas

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF10</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro de pessoas com CPF/RG únicos, endereço e bairro</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Pessoas</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>people</code>, <code>bairros</code>, <code>PersonFormPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF11</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Generalização de tutor para pessoa, com múltiplos papéis</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Pessoas</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 Em andamento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Rename concluído (<code>/people/*</code>); <code>people.papeis</code> existe no schema, é aceito por <code>people.create</code>/<code>update</code> e exibido na <code>PersonDetailPage</code> — <strong>falta o editor de papéis no formulário e a derivação automática</strong> ao registrar denúncia, resgate ou castração</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF12</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro da data de cadastro no CadÚnico</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Pessoas</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>people.data_cadastro_cadunico</code>; campo presente na <code>PersonFormPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF13</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Alerta de tutor derivado do histórico de ocorrências</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Pessoas</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>person_dog_history</code>, alerta calculado no backend e exibido na ficha</td>
    </tr>
  </tbody>
</table>

### 3.4 Ocorrências e denúncias

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF14</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro de ocorrência com categoria, gravidade e fotos (imutável)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Ocorrências</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>occurrences</code>, <code>occurrence_photos</code>, retificação via <code>OccurrenceRectifyPage</code> (gera nova ocorrência vinculada)</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF15</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Ocorrência sem animal e/ou sem pessoa vinculados</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Ocorrências</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 Em andamento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">O schema já aceita ocorrência sem pessoa, e a conversão de denúncia pública cria ocorrência sem animal — mas <strong><code>occurrences.create</code> autenticada ainda exige <code>dogId</code></strong>, e não há rota de detalhe para ocorrência sem animal</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF16</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Visão geral consolidada de todas as ocorrências, com filtros</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Ocorrências</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>OccurrencesListPage</code> com filtros por categoria, gravidade, status, bairro e período</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF17</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Portal público de denúncia, sem necessidade de login</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Ocorrências</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Rotas públicas <code>/denuncia</code> e <code>/denuncia/:id/confirmacao</code> fora do <code>ProtectedRoute</code>; <code>publicReports.create</code> sem autenticação; denúncia anônima (nome e contato opcionais)</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF18</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Triagem de denúncias públicas (converter em ocorrência ou arquivar)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Ocorrências</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>publicReports.convertToOccurrence</code> e <code>publicReports.archive</code>, com <code>pendingCount</code> para o painel</td>
    </tr>
  </tbody>
</table>


### 3.5 Adoções e devoluções

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF19</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Fluxo de adoção com avaliação do tutor e aviso de bairro</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Adoções</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/adoptions.ts</code>, <code>AdoptionNewPage</code> (aviso não bloqueante), <code>ReturnNewPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF20</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Upload do termo de adoção assinado em PDF</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Adoções</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>termo_adocao_storage_id</code> com <code>validatePdfStorage</code>; upload na <code>AdoptionNewPage</code>, visível nas fichas</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF21</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Acompanhamento pós-adoção automático (3 meses, depois a cada 6)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Adoções</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>adoption_followups</code>, <code>crons.ts</code> diário → <code>adoptionFollowups.runDaily</code>, <code>AdoptionFollowupsPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF22</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Criação automática de ocorrência de visita sem resposta em 7 dias</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Adoções</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>ESCALATION_AFTER_DAYS = 7</code> em <code>convex/adoptionFollowups.ts</code>; grava <code>ocorrencia_visita_id</code></td>
    </tr>
  </tbody>
</table>

### 3.6 Resgates

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF23</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro de solicitação de resgate com gravidade e descrição</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Resgates</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>rescue_requests</code>, <code>rescues.create</code>, <code>RescueNewPage</code> / <code>RescuesListPage</code>; <code>setOngDescription</code> registra o atendimento ao chamado</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF24</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Alerta imediato para gravidade alta (opcional por usuário)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Resgates</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>fanOutNotification</code> em <code>rescues.create</code> quando <code>gravidade === "alta"</code>, respeitando <code>users.receber_alertas_resgate</code></td>
    </tr>
  </tbody>
</table>

### 3.7 Castração

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF25</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Fila de solicitações de castração (ordem de chegada, reordenável)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Castração</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>castration_requests</code> ordenada por <code>data_solicitacao</code>; <code>castration.updateDataSolicitacao</code> reordena e registra na auditoria</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF26</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Criação de cadastro de animal ao concluir uma castração</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Castração</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>castration.markRealizada</code> insere em <code>dogs</code> quando não há <code>dog_id</code>, sem exigir microchip</td>
    </tr>
  </tbody>
</table>

### 3.8 Atendimentos veterinários

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF27</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro de catálogos de Serviços e Insumos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>services</code>, <code>supplies</code>, <code>ServicesCatalogPage</code> / <code>SuppliesCatalogPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF28</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Registro de atendimento com cálculo automático do valor total</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>service_appointments.valor_total</code> calculado no backend a partir de serviços, insumos e desconto</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF29</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Leitura automática de XML de nota fiscal (número, valor, data)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/lib/nfe.ts</code> (<code>fast-xml-parser</code>) → <code>appointments.parseNotaFiscal</code>; XML inválido não bloqueia, cai em preenchimento manual</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF30</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Prontuário médico por animal, com histórico cronológico</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>medical_records</code> (anamnese, diagnóstico, procedimentos, medicamentos, peso, temperatura, anexos), índice <code>by_dog_and_date</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF31</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Emissão de comprovante de venda para impressão</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>AppointmentReceiptPage</code>, alimentada por <code>organization_settings</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF32</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Notificação de microchip pendente após atendimento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Notificação <code>microchip_pendente</code> disparada na conclusão do atendimento quando o animal não tem microchip</td>
    </tr>
  </tbody>
</table>

### 3.9 Configurações, relatórios e navegação

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF33</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cadastro dos dados institucionais da ONG (razão social, CNPJ, logo)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Configurações</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>organization_settings</code>, <code>OrganizationSettingsPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF34</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Hub de relatórios operacionais com exportação em CSV</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Relatórios</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/reports.ts</code> com <code>exportCsv</code>, permissão <code>reports.read</code>, <code>ReportsPage</code> / <code>ReportDetailPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF35</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Busca global entre módulos, respeitando permissões</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Navegação</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/search.ts</code>, componente <code>GlobalSearch</code> no header desktop e mobile</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF36</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Calendário consolidando lembretes, agendamentos e atendimentos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Navegação</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>convex/calendar.ts</code>, rota <code>/calendar</code>, filtros por período e tipo</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF37</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Reorganização do menu em módulos agrupados</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Navegação</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>navigation.ts</code> com os grupos Cadastros, Ocorrências, Adoções e devoluções, Operação e Gestão; bottom nav de campo</td>
    </tr>
  </tbody>
</table>

### 3.10 Equipe, notificações e auditoria

<table style="border-collapse:collapse;width:100%;font-size:90%;">
  <thead>
    <tr>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">ID</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Requisito</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Módulo</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação no código</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF38</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Gestão de equipe, com desativação de usuário</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Equipe</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>users.ativo</code>, marcação de veterinário, <code>TeamPage</code> / <code>TeamUserPage</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF39</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Notificações internas (in-app)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Equipe</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>notifications</code>, <code>NotificationsPage</code>, tipos incluindo <code>rescue_alert</code> e <code>microchip_pendente</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RF40</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Log de auditoria com exportação em CSV</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Equipe</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>audit_logs</code>, <code>recordAudit</code> em todas as ações sensíveis, <code>AuditPage</code>, <code>convex/exports.ts</code></td>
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
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Categoria</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Prioridade</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Status</th>
      <th style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#A85A20;color:#FFFFFF;text-align:left;">Verificação</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF01</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Interface mobile-first, responsiva (360/390px, tablet, desktop)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Qualidade</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Tailwind CSS v4 + shadcn/ui; responsividade faz parte da definição de pronto de cada item</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF02</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Autorização sempre validada no backend, nunca só na interface</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Segurança</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>requirePermission</code> / <code>hasPermission</code> em todas as mutations e queries do Convex</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF03</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Cobertura de testes automatizados para regras e fluxos críticos</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Qualidade</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 Em andamento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">58 arquivos de teste (Vitest + Testing Library) e suíte E2E em Playwright; lacunas conhecidas: microchip opcional, status comunitário, UI de CadÚnico, papéis e upload do termo</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF04</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Sistema web, sem aplicativo nativo e sem funcionamento offline</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Restrição</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FADCE0;color:#A83248;font-weight:600;white-space:nowrap;">🟥 Must</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">SPA React + Vite, sem service worker de offline</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF05</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Identidade visual "Caramelo": tema claro por padrão, tom acolhedor</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Experiência</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FBE3CC;color:#9C540F;font-weight:600;white-space:nowrap;">🟧 Should</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><code>DESIGN.md</code>, tokens em <code>src/index.css</code></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF06</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Suporte a uma única ONG e cidade (sem multi-tenant)</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Restrição</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6DCE4;color:#2C3E50;font-weight:600;white-space:nowrap;">⬜ Won't</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D4EFDF;color:#196F3D;font-weight:600;white-space:nowrap;">✅ Concluído</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Schema sem chave de tenant; <code>users.organizacao</code> é rótulo, não isolamento</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF07</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Conformidade formal com a LGPD</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Restrição</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6DCE4;color:#2C3E50;font-weight:600;white-space:nowrap;">⬜ Won't</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ Planejado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Fora do escopo desta fase, por decisão explícita do cliente</td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>RNF08</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Proteção anti-spam no portal público de denúncia</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Segurança</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#FCF3CF;color:#7D6608;font-weight:600;white-space:nowrap;">🟨 Could</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ Planejado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">Decisão registrada em <code>convex/publicReports.ts</code>: "sem proteção anti-spam na v1"</td>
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
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">5</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>43</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#D6EAF8;color:#1B4F72;font-weight:600;white-space:nowrap;">🔄 Em andamento</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">2</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">1</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>3</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;background:#EAECEE;color:#4D5656;font-weight:600;white-space:nowrap;">⏳ Planejado</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">0</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;">2</td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>2</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>Total</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>40</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>8</strong></td>
      <td style="border:1px solid #D5D8DC;padding:6px 10px;vertical-align:top;"><strong>48</strong></td>
    </tr>
  </tbody>
</table>

Dos 23 requisitos *Must have* funcionais, **21 estão concluídos** e 2 estão
parcialmente implementados (RF11 e RF15).
