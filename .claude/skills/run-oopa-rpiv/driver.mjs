// Driver do OOPA para agentes: abre uma rota no Vite dev server com o
// Chromium do Playwright, opcionalmente faz login, executa passos e tira
// screenshot. Não sobe servidor — o Vite precisa estar rodando (ver SKILL.md).
//
// Uso:
//   node .claude/skills/run-oopa-rpiv/driver.mjs <rota sem barra inicial> [opções] [-- passo ...]
//
// Opções:
//   --viewport desktop|mobile|tablet   (padrão: mobile, 390x844 — o app é mobile-first)
//   --out <arquivo.png>                (padrão: $TEMP/oopa-shots/<rota>.png)
//   --login                            usa OOPA_EMAIL / OOPA_PASSWORD do ambiente
//   --base <url>                       (padrão: http://127.0.0.1:5173)
//
// Passos (depois de "--"), executados em ordem:
//   fill:<label>=<valor>     preenche o campo pelo rótulo acessível
//   click:<nome>             clica no botão ou link com esse nome acessível
//   wait:<texto>             espera o texto aparecer (regex, sem diferenciar caixa)
//   goto:<rota>              navega para outra rota
//   shot:<arquivo.png>       screenshot intermediário
//
// Saída: URL final, headings visíveis, alertas e erros de console.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "@playwright/test";

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
};

const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
const opts = sep === -1 ? argv : argv.slice(0, sep);
const steps = sep === -1 ? [] : argv.slice(sep + 1);

// O Git Bash converte "/login" em "C:/Program Files/Git/login" (MSYS path
// conversion). Rotas entram sem a barra inicial — "login", "dogs/new".
const toRoute = (raw) => {
  if (/^[A-Za-z]:[\\/]/.test(raw)) {
    throw new Error(`rota "${raw}" foi reescrita pelo Git Bash; passe sem a barra inicial (ex.: login)`);
  }
  return raw.startsWith("/") ? raw : `/${raw}`;
};
const rawRoute = opts.find((a, i) => !a.startsWith("--") && !opts[i - 1]?.match(/^--(viewport|out|base)$/)) ?? "";
const route = toRoute(rawRoute);
const flag = (name) => {
  const i = opts.indexOf(`--${name}`);
  return i === -1 ? undefined : opts[i + 1];
};
const base = flag("base") ?? "http://127.0.0.1:5173";
const viewportName = flag("viewport") ?? "mobile";
const slug = route.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root";
const out = flag("out") ?? join(tmpdir(), "oopa-shots", `${slug}-${viewportName}.png`);

const consoleErrors = [];
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: VIEWPORTS[viewportName],
  isMobile: viewportName === "mobile",
  hasTouch: viewportName !== "desktop",
  locale: "pt-BR",
});
const page = await context.newPage();
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const shoot = async (file) => {
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
  console.log(`screenshot: ${file}`);
};

// O Convex é realtime: "networkidle" nunca chega (o websocket fica aberto).
// Espera o carregamento do DOM e dá um respiro para as queries responderem.
const settle = async () => {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(1500);
};

try {
  if (opts.includes("--login")) {
    const { OOPA_EMAIL, OOPA_PASSWORD } = process.env;
    if (!OOPA_EMAIL || !OOPA_PASSWORD) throw new Error("--login exige OOPA_EMAIL e OOPA_PASSWORD no ambiente");
    await page.goto(`${base}/login`);
    await page.getByLabel("Email").fill(OOPA_EMAIL);
    await page.getByLabel("Senha").fill(OOPA_PASSWORD);
    await page.getByRole("button", { name: /entrar/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15_000 });
  }

  await page.goto(`${base}${route}`);
  await settle();

  for (const step of steps) {
    const [kind, ...rest] = step.split(":");
    const arg = rest.join(":");
    console.log(`> ${step}`);
    if (kind === "fill") {
      const [label, ...value] = arg.split("=");
      await page.getByLabel(label, { exact: true }).fill(value.join("="));
    } else if (kind === "click") {
      await page.getByRole("button", { name: arg }).or(page.getByRole("link", { name: arg })).first().click();
      await settle();
    } else if (kind === "wait") {
      await page.getByText(new RegExp(arg, "i")).first().waitFor({ timeout: 15_000 });
    } else if (kind === "goto") {
      await page.goto(`${base}${toRoute(arg)}`);
      await settle();
    } else if (kind === "shot") {
      await shoot(arg);
    } else {
      throw new Error(`passo desconhecido: ${step}`);
    }
  }

  await shoot(out);
  console.log(`url: ${page.url()}`);
  const headings = await page.getByRole("heading").allInnerTexts();
  console.log(`headings: ${JSON.stringify(headings)}`);
  const alerts = await page.getByRole("alert").allInnerTexts();
  if (alerts.length) console.log(`alerts: ${JSON.stringify(alerts)}`);
} catch (err) {
  await shoot(out.replace(/\.png$/, "-error.png")).catch(() => {});
  console.error(`ERRO: ${err.message}`);
  process.exitCode = 1;
} finally {
  if (consoleErrors.length) console.log(`console errors: ${JSON.stringify(consoleErrors)}`);
  await browser.close();
}
