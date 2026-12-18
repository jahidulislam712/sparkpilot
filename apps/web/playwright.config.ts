import { defineConfig, devices } from "@playwright/test";

const apiPort = process.env.E2E_API_PORT ?? "3001";
const webPort = process.env.E2E_WEB_PORT ?? "3000";
const apiUrl = `http://127.0.0.1:${apiPort}`;
const webUrl = `http://127.0.0.1:${webPort}`;
const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://sparkpilot:sparkpilot@127.0.0.1:5433/sparkpilot";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: webUrl,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "exec ../api/node_modules/.bin/tsx ../api/src/main.ts",
      url: `${apiUrl}/health/ready`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: "test",
        API_HOST: "127.0.0.1",
        API_PORT: apiPort,
        CORS_ORIGINS: webUrl,
        WEB_APP_URL: webUrl,
        DATABASE_URL: databaseUrl,
        JWT_SECRET: process.env.JWT_SECRET ?? "playwright-e2e-jwt-secret-at-least-32-chars",
        EMAIL_MODE: "smtp",
        SMTP_HOST: process.env.SMTP_HOST ?? "127.0.0.1",
        SMTP_PORT: process.env.MAILPIT_SMTP_PORT ?? "1025",
        SMTP_SECURE: "false",
        SMTP_FROM: "no-reply@sparkpilot.local",
        RATE_LIMIT_POINTS: "1000",
        AUTH_RATE_LIMIT_POINTS: "100",
      },
    },
    {
      command: `exec ./node_modules/.bin/next dev --hostname 127.0.0.1 --port ${webPort}`,
      url: `${webUrl}/login`,
      reuseExistingServer: false,
      timeout: 90_000,
      env: {
        ...process.env,
        PORT: webPort,
        HOSTNAME: "127.0.0.1",
        API_ORIGIN: apiUrl,
        NEXT_PUBLIC_API_URL: "",
      },
    },
  ],
});
