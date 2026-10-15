---
name: run-oopa-rpiv
description: Run, start, launch, screenshot and drive the OOPA web app (Vite + React + Convex) locally — sobe o Vite dev server e dirige o app com Playwright (login, preencher formulário, clicar, screenshot em mobile/desktop). Use when asked to run the app, open a page, take a screenshot, check a screen, or confirm a change works in the real app instead of only in tests.
---

# Rodar e dirigir o OOPA

SPA Vite + React falando com um deployment **Convex na nuvem** (o de dev de
cada pessoa, apontado por `.env.local`). O caminho do agente é: subir o Vite em
background e dirigir o app com
[`driver.mjs`](driver.mjs), um script Playwright que abre uma rota,
opcionalmente faz login, executa passos (`fill`/`click`/`wait`/`goto`/`shot`) e
tira screenshot.

Caminhos relativos a `OOPA-RPIV/`. Comandos para a tool **Bash** (Git Bash).

## Pré-requisitos

- Node 24, `npm install` feito, `.env.local` com `VITE_CONVEX_URL` (gerado por
  `npm run dev:convex` na primeira vez — isso exige terminal interativo, ver
  README).
- Chromium do Playwright na versão que o `node_modules` pede:

```bash
npx playwright install chromium
```

## Subir o frontend

```bash
(npx vite --host 127.0.0.1 --port 5173 --strictPort > "$TEMP/oopa-vite.log" 2>&1 &)
for i in $(seq 1 30); do curl -sf http://127.0.0.1:5173/ >/dev/null && break; sleep 1; done
```

Não é preciso `npm run dev:convex` para dirigir o app: o frontend fala direto
com o deployment. Só rode-o se a mudança for em `convex/` — ele publica as
funções locais no seu deployment de dev.

## Dirigir (caminho do agente)

```bash
D=.claude/skills/run-oopa-rpiv/driver.mjs
node $D denuncia                                   # screenshot mobile (390x844)
node $D dogs --viewport desktop                    # sem login -> redireciona para /login
node $D login -- fill:Email=naoexiste@ong.local fill:Senha=senhaerrada123 click:Entrar
```

- **Rota sem barra inicial** (`login`, `dogs/new`) — ver Gotchas.
- `--viewport desktop|mobile|tablet` (padrão `mobile`), `--out arquivo.png`.
- Passos depois de `--`: `fill:<rótulo>=<valor>`, `click:<nome acessível>`,
  `wait:<regex>`, `goto:<rota>`, `shot:<arquivo.png>`.
- Screenshots vão para `$TEMP/oopa-shots/<rota>-<viewport>.png`; em falha, o
  arquivo recebe sufixo `-error.png`. **Abra o PNG e olhe.**
- A saída imprime URL final, headings, `role=alert` e erros de console — os
  erros do Convex (`[CONVEX A(auth:signIn)] ...`) aparecem ali.
- `--login` lê `OOPA_EMAIL` / `OOPA_PASSWORD` do ambiente. Conta de dev para
  agente: `agent@ong.local`, criada com
  `npx convex run bootstrap:ensureDevAdmin '{"email":"agent@ong.local","password":"..."}'`
  (idempotente: se existe, só realinha as permissões). **Hoje o login falha no
  servidor** — ver Troubleshooting.

## Parar

```bash
netstat -ano | grep -E "127.0.0.1:5173 .*LISTENING" | awk '{print $NF}' | sort -u | while read p; do taskkill //PID $p //T //F; done
```

## Caminho humano

`npm run dev` e abrir `http://localhost:5173`. `npm run test:e2e` faz build +
preview na porta 4173 e roda `e2e/` em quatro viewports.

## Testes

```bash
npx vitest run
```

~30 s, 432 testes. Em 2026-09-28, na branch `issue/21-convite-conta-existente`,
2 falhavam em `convex/dogs.isolation.test.ts` (microchip entre ONGs).

## Gotchas

- **O Git Bash reescreve `/login` como `C:/Program Files/Git/login`** (MSYS path
  conversion) antes de o Node ver o argumento. Por isso o driver recebe rotas
  sem barra e recusa, com mensagem clara, uma rota que já chegou reescrita.
- **`networkidle` nunca chega**: o cliente Convex mantém um websocket aberto. O
  driver espera `domcontentloaded` + 1,5 s depois de cada navegação/clique.
- **Screenshot `fullPage` desenha a barra fixa de "Enviar denúncia" no meio da
  página** — é artefato da costura do Playwright, não bug de layout. Para
  conferir a barra, use screenshot só da viewport.
- **Erro do Convex vaza cru na tela de login**: senha errada mostra
  `[CONVEX A(auth:signIn)] ... InvalidAccountId Called by client` em vez da
  mensagem amigável. Um `wait:` pela mensagem amigável estoura o timeout.
- **`npx playwright --version` não diz qual browser o `node_modules` usa**: ele
  dizia 1.60 com três builds de Chromium baixados, e mesmo assim o launch pedia
  outro (`chromium_headless_shell-1223`). `npx playwright install chromium`
  resolve.
- Sem login, toda rota de `AppLayout`/`PlatformLayout` redireciona para
  `/login`. Só `login`, `reset-password`, `accept-invite/:token` e `denuncia`
  renderizam anônimas.

## Troubleshooting

| Sintoma | Correção |
|---|---|
| `Executable doesn't exist at ...ms-playwright\chromium_headless_shell-NNNN` | `npx playwright install chromium` |
| `Cannot navigate to invalid URL` com `C:/Program Files/Git/...` na URL | passe a rota sem a barra inicial |
| `--login` estoura timeout; console: `Missing environment variable JWT_PRIVATE_KEY` | o deployment de dev não tem as chaves do Convex Auth (`JWT_PRIVATE_KEY`, `JWKS`). Ninguém consegue logar nele até alguém configurá-las — é configuração do deployment, peça ao dono. |
| console: `InvalidAccountId` | email não existe no deployment; crie com `bootstrap:ensureDevAdmin` |
