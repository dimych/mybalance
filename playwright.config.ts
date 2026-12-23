import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

const testEnv = config({ path: ".env.test", quiet: true, processEnv: {} }).parsed ?? {};

/** Anonymous app (like a local run). */
export const PORT = 3100;
/** Same build with AUTH_ENABLED=1 (like the deployed app), fake Google credentials. */
export const AUTH_PORT = 3101;
export const AUTH_MCP_TOKEN = "e2e-mcp-token";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // all tests share one database
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  // Uses the locally installed Google Chrome, so no Playwright browser download is needed.
  projects: [{ name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome", headless: true } }],
  // `pnpm test:e2e` runs `next build` once before Playwright; both servers reuse that build.
  webServer: [
    {
      command: `pnpm start --port ${PORT}`,
      url: `http://127.0.0.1:${PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { ...testEnv },
    },
    {
      command: `pnpm start --port ${AUTH_PORT}`,
      url: `http://127.0.0.1:${AUTH_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...testEnv,
        AUTH_ENABLED: "1",
        BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0001",
        BETTER_AUTH_URL: `http://127.0.0.1:${AUTH_PORT}`,
        GOOGLE_CLIENT_ID: "e2e-fake-client-id",
        GOOGLE_CLIENT_SECRET: "e2e-fake-client-secret",
        ALLOWED_EMAILS: "owner@gmail.com",
        MCP_TOKEN: AUTH_MCP_TOKEN,
      },
    },
  ],
});
