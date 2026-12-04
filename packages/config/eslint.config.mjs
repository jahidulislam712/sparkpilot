import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    ignores: [
      "node_modules/**",
      ".pnpm-store/**",
      ".turbo/**",
      "dist/**",
      "**/dist/**",
      ".next/**",
      "**/.next/**",
      ".next/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "**/.agents/**",
      "**/.claude/**",
      "**/.cursor/**",
      "**/.devin/**",

      // prisma generated files
      "**/db/prisma/contract.d.ts",
      "**/db/migrations/snapshots/**",
    ],
  },
  {
    files: ["**/*.{js,cjs,mjs,jsx,ts,mts,cts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  prettier,
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/packages/*/src/**", "@sparkpilot/*/src/**", "@sparkpilot/*/dist/**"],
              message:
                "Import from the package entry point (e.g. '@sparkpilot/shared'), not its internals.",
            },
          ],
        },
      ],
    },
  },
]);
