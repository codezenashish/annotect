import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

function runNodeScript(source: string, cwd = process.cwd()) {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
    cwd,
    encoding: "utf8",
    timeout: 15_000,
  });
  return {
    code: result.status ?? 1,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

test.describe("Phase 06 UI isolation, SSR hydration, and Vite production exclusion", () => {
  test("Toolbar and anchored dialogs live in Shadow DOM and resist hostile host global CSS", async ({ page }) => {
    await page.goto("/");

    // Inject aggressive global CSS overrides including *, html/body inherited properties, and button !important rules.
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = `
        *, *::before, *::after {
          letter-spacing: 6px !important;
          word-spacing: 12px !important;
          text-transform: uppercase !important;
          text-shadow: 2px 2px 0 rgb(255, 0, 0) !important;
          box-sizing: content-box !important;
        }
        html, body {
          font-size: 28px !important;
          line-height: 2.5 !important;
          color: rgb(255, 0, 255) !important;
        }
        button {
          font-size: 28px !important;
          letter-spacing: 5px !important;
          background: rgb(255, 255, 0) !important;
          border: 4px solid rgb(255, 0, 0) !important;
        }
      `;
      document.head.appendChild(style);
    });

    // No light-DOM token <style data-pageprobe-ui> tag should be injected into document.
    const lightDomTokenStyles = await page.evaluate(() => {
      return [...document.querySelectorAll("style[data-pageprobe-ui]")].filter(
        (el) => el.textContent?.includes("--pp-font"),
      ).length;
    });
    expect(lightDomTokenStyles).toBe(0);

    const launcher = page.getByRole("button", { name: "Open Visor toolbar" });
    await expect(launcher).toBeVisible();

    const launcherIsolation = await launcher.evaluate((el) => {
      const root = el.getRootNode();
      const toolbar = el.closest(".pp-inspect-toolbar");
      const btnStyle = getComputedStyle(el);
      const toolbarStyle = toolbar ? getComputedStyle(toolbar) : null;
      return {
        inShadowRoot: root instanceof ShadowRoot,
        hostTag: root instanceof ShadowRoot ? root.host.className : null,
        toolbarPointerEvents: toolbarStyle?.pointerEvents,
        toolbarBoxSizing: toolbarStyle?.boxSizing,
        fontSize: btnStyle.fontSize,
        letterSpacing: btnStyle.letterSpacing,
        textTransform: btnStyle.textTransform,
        textShadow: btnStyle.textShadow,
      };
    });

    expect(launcherIsolation.inShadowRoot).toBe(true);
    expect(launcherIsolation.hostTag).toContain("pp-overlay-host");
    expect(launcherIsolation.toolbarPointerEvents).toBe("auto");
    expect(launcherIsolation.toolbarBoxSizing).toBe("border-box");
    expect(launcherIsolation.fontSize).toBe("14px");
    expect(launcherIsolation.letterSpacing).toBe("normal");
    expect(launcherIsolation.textTransform).toBe("none");
    expect(launcherIsolation.textShadow).toBe("none");

    await launcher.click();
    const inspectButton = page.getByRole("button", { name: "Inspect", exact: true });
    await expect(inspectButton).toBeVisible();

    // Open Settings dialog (anchored to toolbar inside Shadow DOM) and verify its isolation too.
    await page.getByRole("button", { name: "Settings" }).click();
    const settingsDialog = page.getByRole("dialog", { name: /settings/i });
    await expect(settingsDialog).toBeVisible();

    const settingsIsolation = await settingsDialog.evaluate((el) => {
      const root = el.getRootNode();
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        inShadowRoot: root instanceof ShadowRoot,
        textTransform: cs.textTransform,
        textShadow: cs.textShadow,
        boxSizing: cs.boxSizing,
        withinViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight,
      };
    });

    expect(settingsIsolation.inShadowRoot).toBe(true);
    expect(settingsIsolation.textTransform).toBe("none");
    expect(settingsIsolation.boxSizing).toBe("border-box");
    expect(settingsIsolation.withinViewport).toBe(true);
  });

  test("Shadow DOM pointer drag, focus preservation, keyboard shortcut restoration, and inspect exclusion work", async ({ page }) => {
    await page.goto("/");

    const toolbar = page.locator('[role="group"][aria-label="Visor"]');
    await expect(toolbar).toBeVisible();
    const beforeBox = await toolbar.boundingBox();
    expect(beforeBox).not.toBeNull();

    // Drag launcher inside Shadow DOM using pointer capture.
    const startX = beforeBox!.x + beforeBox!.width / 2;
    const startY = beforeBox!.y + beforeBox!.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 120, startY - 80, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(100);

    const afterDragBox = await toolbar.boundingBox();
    expect(afterDragBox).not.toBeNull();
    expect(beforeBox!.x - afterDragBox!.x).toBeGreaterThan(80);
    expect(beforeBox!.y - afterDragBox!.y).toBeGreaterThan(50);

    // Focus host button and press Alt+Shift+I: focus should move inside toolbar ShadowRoot, then restore on Escape.
    const hostButton = page.getByRole("button", { name: "Inspectable button" });
    await hostButton.focus();
    await page.keyboard.press("Alt+Shift+i");

    const inspectButton = page.getByRole("button", { name: "Inspect", exact: true });
    await expect(inspectButton).toBeVisible();
    await expect(inspectButton).toHaveAttribute("aria-pressed", "true");

    await expect.poll(async () => {
      return await page.evaluate(() => {
        const host = document.activeElement;
        return host?.shadowRoot?.activeElement?.getAttribute("aria-label") ?? null;
      });
    }).toBe("Inspect");

    // Hovering toolbar controls during Inspect mode must NOT trigger hover tooltip for Visor UI.
    const inspectBox = await inspectButton.boundingBox();
    expect(inspectBox).not.toBeNull();
    await page.mouse.move(inspectBox!.x + inspectBox!.width / 2, inspectBox!.y + inspectBox!.height / 2);
    await page.waitForTimeout(100);
    const hoverTooltipCount = await page.locator(".pp-hover-tooltip").count();
    expect(hoverTooltipCount).toBe(0);

    // Press Escape to exit Inspect and restore focus back to the host button.
    await page.keyboard.press("Escape");
    await expect(inspectButton).toHaveAttribute("aria-pressed", "false");
    const restoredLabel = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    expect(restoredLabel).toBe("Inspectable button");

    // Clicking a toolbar tool button while host button has focus preserves host focus via ShadowRoot activeElement check.
    const hideOutlinesBtn = page.getByRole("button", { name: "Hide outlines" });
    await hideOutlinesBtn.click();
    await expect(page.getByRole("button", { name: "Show outlines" })).toBeVisible();
    const hostStillFocused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    expect(hostStillFocused).toBe("Inspectable button");
  });

  test("React 19 SSR renderToString and client hydrateRoot produce zero hydration warnings and preserve host children", async ({ page }) => {
    const ssrResult = runNodeScript(
      `
      import { createElement } from "react";
      import { renderToString } from "react-dom/server";
      import { PageProbe } from "./dist/index.js";

      const hostTree = (enabled) => createElement(
        PageProbe,
        { enabled },
        createElement("main", { id: "ssr-host" },
          createElement("h1", null, "Server Rendered App"),
          createElement("button", { type: "button", id: "ssr-cta" }, "Click target"),
        ),
      );

      console.log(JSON.stringify({
        enabledHtml: renderToString(hostTree(true)),
        disabledHtml: renderToString(hostTree(false)),
      }));
      `,
      path.join(process.cwd(), "packages", "react"),
    );
    expect(ssrResult.code, ssrResult.stderr).toBe(0);
    const { enabledHtml, disabledHtml } = JSON.parse(ssrResult.stdout.trim()) as {
      enabledHtml: string;
      disabledHtml: string;
    };

    expect(enabledHtml).toBe('<main id="ssr-host"><h1>Server Rendered App</h1><button type="button" id="ssr-cta">Click target</button></main>');
    expect(disabledHtml).toBe(enabledHtml);
    expect(enabledHtml).not.toContain("pp-inspect-toolbar");
    expect(enabledHtml).not.toContain("data-pageprobe-ui");

    // Let the fixture finish loading its optimized React dependencies before reading their URLs.
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Open Visor toolbar" })).toBeVisible();
    const pageProbeResponse = await page.request.get("/@fs" + path.join(process.cwd(), "packages", "react", "dist", "PageProbe.js"));
    const demoResponse = await page.request.get("/src/main.tsx");
    expect(pageProbeResponse.ok()).toBe(true);
    expect(demoResponse.ok()).toBe(true);
    const reactUrl = (await pageProbeResponse.text()).match(/\/node_modules\/\.vite\/deps\/react\.js\?v=[a-zA-Z0-9_-]+/)?.[0];
    const reactDomUrl = (await demoResponse.text()).match(/\/node_modules\/\.vite\/deps\/react-dom_client\.js\?v=[a-zA-Z0-9_-]+/)?.[0];
    expect(reactUrl, "Expected Vite's optimized React module").toBeDefined();
    expect(reactDomUrl, "Expected Vite's optimized React DOM client module").toBeDefined();

    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      const text = msg.text();
      if (/\[vite\]|WebSocket connection to 'ws:\/\/127\.0\.0\.1:5173/i.test(text)) return;
      if (msg.type() === "error" || (msg.type() === "warning" && /hydrat/i.test(text))) {
        consoleErrors.push(`[${msg.type()}] ${text}`);
      }
    });

    await page.route("**/__phase06-ssr-hydration*", async (route) => {
      const url = new URL(route.request().url());
      const enabled = url.searchParams.get("enabled") !== "false";
      const ssrMarkup = enabled ? enabledHtml : disabledHtml;
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!doctype html>
<html>
  <head>
    <script type="module">
      import { injectIntoGlobalHook } from "/@react-refresh";
      injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
    </script>
  </head>
  <body>
    <div id="ssr-root">${ssrMarkup}</div>
    <script type="module">
      import React from "${reactUrl}";
      import ReactDomClient from "${reactDomUrl}";
      import { PageProbe } from "/@fs${path.join(process.cwd(), "packages", "react", "dist", "PageProbe.js")}";

      window.__hydrationDone = false;
      ReactDomClient.hydrateRoot(
        document.getElementById("ssr-root"),
        React.createElement(
          PageProbe,
          { enabled: ${enabled ? "true" : "false"} },
          React.createElement(
            "main",
            { id: "ssr-host" },
            React.createElement("h1", null, "Server Rendered App"),
            React.createElement("button", { type: "button", id: "ssr-cta" }, "Click target"),
          ),
        ),
      );
      window.__hydrationDone = true;
    </script>
  </body>
</html>`,
      });
    });

    // Case 1: enabled=true hydrates with 0 warnings and mounts inspector on client afterwards.
    await page.goto("/__phase06-ssr-hydration?enabled=true");
    await page.waitForFunction(() => (window as unknown as { __hydrationDone?: boolean }).__hydrationDone === true);
    await expect(page.locator("#ssr-host h1")).toHaveText("Server Rendered App");
    await expect(page.getByRole("button", { name: "Open Visor toolbar" })).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);

    // Case 2: enabled=false hydrates with 0 warnings, preserves children, and emits 0 inspector hosts.
    await page.goto("/__phase06-ssr-hydration?enabled=false");
    await page.waitForFunction(() => (window as unknown as { __hydrationDone?: boolean }).__hydrationDone === true);
    await expect(page.locator("#ssr-host h1")).toHaveText("Server Rendered App");
    await page.waitForTimeout(150);
    expect(await page.locator("[data-pageprobe-ui]").count()).toBe(0);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("Vite production build excludes PageProbe runtime code when gated with import.meta.env.DEV", async () => {
    const distAssetsDir = path.join(process.cwd(), "examples", "react-vite", "dist", "assets");
    expect(fs.existsSync(distAssetsDir)).toBe(true);
    const files = fs.readdirSync(distAssetsDir).filter((file) => file.endsWith(".js"));
    expect(files.length).toBeGreaterThan(0);

    const bundleText = files
      .map((file) => fs.readFileSync(path.join(distAssetsDir, file), "utf8"))
      .join("\n");

    expect(bundleText).not.toContain("pp-inspect-toolbar");
    expect(bundleText).not.toContain("InspectToolbar");
    expect(bundleText).not.toContain("createPageProbeBridge");
    expect(bundleText).not.toContain("pageprobe.annotations.v1");
  });
});
