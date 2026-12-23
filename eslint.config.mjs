import config from "@sparkpilot/config/eslint";

export default [
  ...config,
  {
    files: ["apps/web/**/*.{js,cjs,mjs,jsx,ts,mts,cts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@sparkpilot/config/env",
              message: "Use the web app's own lib/env.ts instead.",
            },
            {
              name: "@sparkpilot/db",
              message: "The web app must access data through the API.",
            },
          ],
          patterns: [
            {
              group: ["**/packages/*/src/**", "@sparkpilot/*/src/**", "@sparkpilot/*/dist/**"],
              message:
                "Import from the package entry point (e.g. '@sparkpilot/shared'), not its internals.",
            },
            {
              group: ["@sparkpilot/db/**"],
              message: "The web app must access data through the API.",
            },
          ],
        },
      ],
    },
  },
];
