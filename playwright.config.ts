import fs from "node:fs";
import { defineConfig } from "@playwright/test";

import { marketingTestOrigin } from "./apps/web/test/fixtures/integration";

const SYSTEM_CHROME_PATH = "/usr/bin/google-chrome-stable";
const configuredExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
const executablePath = configuredExecutable
  ? configuredExecutable
  : fs.existsSync(SYSTEM_CHROME_PATH)
    ? SYSTEM_CHROME_PATH
    : undefined;

export default defineConfig({
  testDir: "./apps/web/test",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: marketingTestOrigin,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        viewport: { width: 1280, height: 800 },
        launchOptions: executablePath ? { executablePath } : undefined,
      },
    },
    { name: "firefox", use: { browserName: "firefox", viewport: { width: 1280, height: 800 } } },
    { name: "webkit", use: { browserName: "webkit", viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: "pnpm --filter @annotect/web start --hostname 127.0.0.1 --port 4298",
    url: marketingTestOrigin,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
