import { defineConfig, devices } from "@playwright/test";

import { TWO_ORGANIZATIONS_STATE } from "./e2e/authState";

// Specs autenticadas (`*.auth.spec.ts`) rodam num projeto só, depois do setup
// que semeia a base: a ONG ativa é estado da conta no servidor, e quatro
// viewports trocando a mesma conta em paralelo disputariam esse estado.
const AUTHENTICATED_SPEC = /.*\.auth\.spec\.ts/;

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  fullyParallel: true,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run build && npm run preview -- --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      use: {
        ...devices["Desktop Chrome"],
      },
    },
    {
      name: "authenticated",
      testMatch: AUTHENTICATED_SPEC,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: TWO_ORGANIZATIONS_STATE,
      },
    },
    {
      name: "desktop-chrome",
      testIgnore: AUTHENTICATED_SPEC,
      use: {
        ...devices["Desktop Chrome"],
      },
    },
    {
      name: "mobile-360",
      testIgnore: AUTHENTICATED_SPEC,
      use: {
        browserName: "chromium",
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "mobile-390",
      testIgnore: AUTHENTICATED_SPEC,
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "tablet-768",
      testIgnore: AUTHENTICATED_SPEC,
      use: {
        browserName: "chromium",
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
      },
    },
  ],
});
