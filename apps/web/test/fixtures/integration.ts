import path from "node:path";
import { test as baseTest } from "@playwright/test";
import { build } from "esbuild";

export const marketingTestOrigin = "http://127.0.0.1:4298";
export const integrationPath = "/__annotect-test";
export const integrationModulePath = `${integrationPath}/harness.js`;
const integrationStylesPath = `${integrationPath}/harness.css`;

function buildHarness() {
  return build({
    entryPoints: [path.resolve("apps/web/test/fixtures/harness.tsx")],
    bundle: true,
    write: false,
    format: "esm",
    jsx: "automatic",
    outdir: "dist",
    define: { "process.env.NODE_ENV": '"development"' },
  });
}

let harness: ReturnType<typeof buildHarness> | undefined;

export const test = baseTest.extend<{ integrationPage: void }>({
  integrationPage: [async ({ page, context, browserName }, use) => {
    // Chromium treats the intercepted document as public address space.
    if (browserName === "chromium") {
      await context.grantPermissions(["local-network-access"], { origin: marketingTestOrigin });
    }
    await page.route(`**${integrationPath}`, (route) => route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="${integrationStylesPath}"></head><body>
        <div id="integration-test-root"></div><script type="module" src="${integrationModulePath}"></script></body></html>`,
    }));
    await page.route(`**${integrationPath}/harness.*`, async (route) => {
      const stylesheet = new URL(route.request().url()).pathname === integrationStylesPath;
      const extension = stylesheet ? ".css" : ".js";
      const { outputFiles } = await (harness ??= buildHarness());
      const asset = outputFiles.find((file) => file.path.endsWith(extension));
      if (!asset) throw new Error(`Missing integration harness asset ${extension}`);
      await route.fulfill({ body: asset.text, contentType: stylesheet ? "text/css" : "text/javascript" });
    });
    await use();
  }, { auto: true }],
});
