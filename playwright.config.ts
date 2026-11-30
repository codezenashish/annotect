import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const demoManifest = path.join(__dirname, "examples", "react-vite", "package.json");
if (!fs.existsSync(demoManifest)) {
  throw new Error("Browser tests require the local Visor demo at examples/react-vite. See docs/TESTING.md.");
}

const SYSTEM_CHROME_PATH = "/usr/bin/google-chrome-stable";
const configuredExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
const executablePath = configuredExecutable
  ? configuredExecutable
  : fs.existsSync(SYSTEM_CHROME_PATH)
    ? SYSTEM_CHROME_PATH
    : undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:5173",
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
    command: "pnpm --filter @pageprobe/example-react-vite exec vite --host 127.0.0.1 --port 5173 --strictPort",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
