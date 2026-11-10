import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "frontend",
          environment: "jsdom",
          globals: true,
          include: ["src/**/*.{test,spec}.{ts,tsx}"],
          setupFiles: ["./src/test/setup.ts"],
          testTimeout: 15_000,
        },
      },
      {
        extends: true,
        test: {
          name: "convex",
          environment: "edge-runtime",
          globals: true,
          include: ["convex/**/*.test.ts"],
          // Testes que envolvem seedTwoOrganizations + populateDomainEntities ou
          // ações do Convex Auth (convite, acceptInvite) ultrapassam o padrão de
          // 5 s do Vitest. 15 s cobre o pior caso observado (~12 s) com margem.
          testTimeout: 15_000,
        },
      },
    ],
  },
});
