import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import testingLibrary from "eslint-plugin-testing-library";
import vitest from "@vitest/eslint-plugin";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores([
    "dist",
    "coverage",
    "playwright-report",
    "test-results",
    "convex/_generated/**",
    ".convex/**",
    ".agents/**",
    ".claude/**",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.strict,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  {
    files: ["src/**/*.test.{ts,tsx}", "src/**/*.spec.{ts,tsx}"],
    extends: [testingLibrary.configs["flat/react"], vitest.configs.recommended],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...vitest.environments.env.globals,
      },
    },
  },
  {
    files: ["src/components/ui/**/*.tsx", "src/test/render.tsx"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    files: ["playwright.config.ts", "e2e/**/*.ts"],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Isolamento entre ONGs (ADR 0001): arquivos de dominio em convex/ nao
    // importam query/mutation puros do Convex -- usam orgQuery/orgMutation
    // (convex/lib/orgFunctions.ts), que resolvem a organizacao do vinculo e
    // aplicam o isolamento em toda leitura/escrita. `convex/lib/orgFunctions.ts`
    // e a unica excecao de configuracao: e onde query/mutation sao
    // legitimamente embrulhados. Toda outra excecao (autenticacao, portal
    // publico, console da plataforma, builders internos) e um eslint-disable
    // visivel no proprio arquivo, com o motivo, nao uma entrada aqui.
    //
    // internalQuery/internalMutation tambem entram (issue #72): nao sao
    // chamaveis pelo cliente, mas carregam o `ctx.db` cru -- e a porta por onde
    // uma leitura cross-ONG voltaria. action/internalAction ficam de fora: nao
    // tem `ctx.db`, e so alcancam o banco por runQuery/runMutation, que ja
    // passam por esta regra.
    files: ["convex/**/*.ts"],
    ignores: ["convex/lib/orgFunctions.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["./_generated/server", "../_generated/server", "**/_generated/server"],
              importNames: ["query", "mutation"],
              message:
                "Arquivos de dominio nao importam query/mutation puros -- use orgQuery/orgMutation de convex/lib/orgFunctions.ts, que resolvem a ONG ativa e aplicam o isolamento. Excecao real (autenticacao, portal publico, console da plataforma)? declare com eslint-disable-next-line nesta linha, explicando o motivo -- ver o cabecalho de convex/lib/orgFunctions.ts.",
            },
            {
              group: ["./_generated/server", "../_generated/server", "**/_generated/server"],
              importNames: ["internalQuery", "internalMutation"],
              message:
                "internalQuery/internalMutation carregam o ctx.db cru, sem o isolamento por ONG. Prefira receber a organizacao de quem chama e ler pelo indice dela; se o acesso cross-ONG for de proposito (cron, provisionamento, bootstrap), declare com eslint-disable-next-line nesta linha, explicando o motivo -- ver o cabecalho de convex/lib/orgFunctions.ts.",
            },
          ],
        },
      ],
      // `memberships` fica fora de ORG_RULES (convex/lib/rowLevelSecurity.ts)
      // porque precisa ser lida atraves de ONGs. O que sustenta essa exclusao e
      // nenhuma funcao aceitar um _id de vinculo vindo do cliente -- todo acesso
      // passa por helper com indice by_user*/by_organization* (issue #72).
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.object.name='v'][callee.property.name='id'][arguments.0.value='memberships']",
          message:
            "Nenhuma funcao do Convex recebe v.id(\"memberships\"): a tabela fica fora do isolamento por ONG (ver convex/lib/rowLevelSecurity.ts), e um _id de vinculo vindo do cliente seria lido sem filtro. Resolva o vinculo pelo usuario e pela ONG (getMembership em convex/lib/memberships.ts).",
        },
      ],
    },
  },
  {
    // Fronteira da Camada de Dominio (Issue #130):
    // Objetos de valor e entidades sao TypeScript puro para que o frontend
    // possa importa-los sem dependencias de servidor, ctx ou infraestrutura.
    files: [
      "convex/domain/valueObjects/**/*.{ts,tsx}",
      "convex/domain/entities/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["convex/server", "**/_generated/server", "**/_generated/server.js"],
              message:
                "Objetos de valor e entidades de Dominio devem ser TypeScript puro e nao podem depender do servidor Convex.",
            },
            {
              group: ["react", "react-dom", "react/*", "react-dom/*"],
              message:
                "A camada de Dominio nao pode depender de React ou de bibliotecas de UI.",
            },
            {
              group: ["**/lib/**", "../lib/**", "../../lib/**"],
              message:
                "A camada de Dominio nao pode depender de modulos de Infraestrutura (convex/lib).",
            },
            {
              // Objetos de valor e entidades sao o nucleo: as cadeias de
              // DataValidator (convex/domain/validation) consultam o banco e
              // dependem deles, nunca o contrario. E o frontend (`@/`) nunca
              // entra no Dominio -- e ele que importa o Dominio.
              group: ["**/validation/**", "../validation/*", "../../validation/*", "@/*"],
              message:
                "Objetos de valor e entidades nao dependem das cadeias de validacao (convex/domain/validation) nem do frontend.",
            },
          ],
        },
      ],
    },
  },
]);

