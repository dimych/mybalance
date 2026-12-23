import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

const testEnv = config({ path: ".env.test", quiet: true, processEnv: {} }).parsed ?? {};
const PORT = 3100;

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
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { ...testEnv },
  },
});
