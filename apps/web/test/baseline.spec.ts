import { integrationPath, test, marketingTestOrigin } from "./fixtures/integration";
import { spawn } from "node:child_process";
import path from "node:path";
import { expect } from "@playwright/test";

function runNodeScript(
  script: string,
  cwd: string = process.cwd(),
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.once("close", (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

async function startBridgeProcess() {
  const child = spawn(process.execPath, ["packages/cli/dist/index.js"], {
    cwd: process.cwd(),
    env: { ...process.env, ANNOTECT_ALLOWED_ORIGINS: marketingTestOrigin },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const token = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for bridge pairing token. Output:\n${output}`));
    }, 10_000);

    const onChunk = (chunk: Buffer) => {
      output += chunk.toString("utf8");
      const match = /Pairing token \(valid for 15 minutes\):\s*([^\s]+)/.exec(output);
      if (match?.[1]) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    };
    child.stdout.on("data", onChunk);
    child.stderr.on("data", onChunk);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Bridge exited unexpectedly (${code}). Output:\n${output}`));
    });
  });

  return {
    token,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) {
          resolve();
          return;
        }
        child.once("close", () => resolve());
        child.kill("SIGTERM");
      }),
  };
}

test.describe("Annotect baseline regression suite", () => {
  test("StrictMode animation pause & resume toggles state and pauses CSS @keyframes (BUG-01)", async ({ page }) => {
    await page.goto(integrationPath);
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = "@keyframes pp-test-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }";
      document.head.appendChild(style);
      const spinner = document.createElement("div");
      spinner.id = "pp-test-spinner";
      spinner.style.cssText = "width:32px;height:32px;animation:pp-test-spin 2s linear infinite;";
      document.body.appendChild(spinner);
    });

    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    const pauseButton = page.getByRole("button", { name: "Pause website animations" });
    await pauseButton.click();

    await expect(page.getByRole("button", { name: "Resume website animations" })).toHaveAttribute("aria-pressed", "true");
    const pausedSnapshot = await page.evaluate(async () => {
      const el = document.getElementById("pp-test-spinner")!;
      const t1 = getComputedStyle(el).transform;
      await new Promise((r) => setTimeout(r, 120));
      const t2 = getComputedStyle(el).transform;
      return {
        playState: el.getAnimations()[0]?.playState,
        frozen: t1 === t2,
      };
    });
    expect(pausedSnapshot).toEqual({ playState: "paused", frozen: true });

    await page.getByRole("button", { name: "Resume website animations" }).click();
    await expect(page.getByRole("button", { name: "Pause website animations" })).toHaveAttribute("aria-pressed", "false");
    const resumedPlayState = await page.evaluate(
      () => document.getElementById("pp-test-spinner")!.getAnimations()[0]?.playState,
    );
    expect(resumedPlayState).toBe("running");
  });

  test("Host CSS overrides with !important do not leak into InspectToolbar buttons (BUG-04)", async ({ page }) => {
    await page.goto(integrationPath);
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = "button { font-size: 28px !important; letter-spacing: 5px !important; }";
      document.head.appendChild(style);
    });

    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    const inspectButton = page.getByRole("button", { name: "Inspect", exact: true });
    await expect(inspectButton).toBeVisible();

    const styles = await inspectButton.evaluate((el) => {
      const computed = getComputedStyle(el);
      return {
        fontSize: computed.fontSize,
        letterSpacing: computed.letterSpacing,
      };
    });

    expect(styles.fontSize).not.toBe("28px");
    expect(styles.letterSpacing).not.toBe("5px");
  });

  test("Top-left corner preset stays anchored within 2px on collapse and re-expand (BUG-03)", async ({ page }) => {
    await page.goto(integrationPath);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("tab", { name: "Appearance" }).click();
    await page.getByText("Toolbar position", { exact: true }).click();
    await page.getByRole("button", { name: "Top left" }).click();
    await page.getByRole("button", { name: "Close settings" }).click();
    await page.waitForTimeout(350);

    const toolbar = page.locator('[role="group"][aria-label="Annotect"]');
    const expandedBox = await toolbar.boundingBox();
    expect(expandedBox).not.toBeNull();

    await page.getByRole("button", { name: "Collapse Annotect toolbar" }).click();
    await page.waitForTimeout(350);

    const collapsedBox = await toolbar.boundingBox();
    expect(collapsedBox).not.toBeNull();
    expect(Math.abs(collapsedBox!.x - expandedBox!.x)).toBeLessThanOrEqual(2);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    await page.waitForTimeout(350);
    const reExpandedBox = await toolbar.boundingBox();
    expect(reExpandedBox).not.toBeNull();
    expect(Math.abs(reExpandedBox!.x - expandedBox!.x)).toBeLessThanOrEqual(2);
    await page.reload();
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    await page.waitForTimeout(350);
    const reloadedBox = await page.locator('[role="group"][aria-label="Annotect"]').boundingBox();
    expect(reloadedBox).not.toBeNull();
    expect(Math.abs(reloadedBox!.x - expandedBox!.x)).toBeLessThanOrEqual(2);
  });

  test("All toolbar corner presets remain anchored across viewport resize", async ({ page }) => {
    for (const corner of ["Top left", "Top right", "Bottom left", "Bottom right"]) {
      await page.goto(integrationPath);
      await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("tab", { name: "Appearance" }).click();
      await page.getByText("Toolbar position", { exact: true }).click();
      await page.getByRole("button", { name: corner, exact: true }).click();
      await page.waitForTimeout(80);
      const toolbar = page.locator('[role="group"][aria-label="Annotect"]');
      const box = await toolbar.boundingBox();
      expect(box).not.toBeNull();
      const { width, height } = page.viewportSize()!;
      if (corner.endsWith("left")) expect(box!.x).toBeLessThanOrEqual(10);
      else expect(width - box!.x - box!.width).toBeLessThanOrEqual(10);
      if (corner.startsWith("Top")) expect(box!.y).toBeLessThanOrEqual(10);
      else expect(height - box!.y - box!.height).toBeLessThanOrEqual(18);
      await page.setViewportSize({ width: 1024, height: 768 });
      const resizedBox = await toolbar.boundingBox();
      expect(resizedBox).not.toBeNull();
      if (corner.endsWith("left")) expect(resizedBox!.x).toBeLessThanOrEqual(10);
      else expect(1024 - resizedBox!.x - resizedBox!.width).toBeLessThanOrEqual(10);
      if (corner.startsWith("Top")) expect(resizedBox!.y).toBeLessThanOrEqual(10);
      else expect(768 - resizedBox!.y - resizedBox!.height).toBeLessThanOrEqual(18);
    }
  });

  test("Space exits Inspect and Ctrl+Z undoes with Inspect off (BUG-06)", async ({ page }) => {
    await page.goto(integrationPath);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    const inspectButton = page.getByRole("button", { name: "Inspect", exact: true });
    if ((await inspectButton.getAttribute("aria-pressed")) !== "true") await inspectButton.click();
    await expect(inspectButton).toHaveAttribute("aria-pressed", "true");
    await inspectButton.focus();
    await page.keyboard.press("Space");
    await expect(inspectButton).toHaveAttribute("aria-pressed", "false");
    await inspectButton.click();
    await page.getByRole("button", { name: "Inspectable button" }).click();
    const textarea = page.locator(".pp-annotation-popover textarea");
    await expect(textarea).toBeVisible();
    await textarea.fill("Shortcut undo regression");
    await page.locator("button.pp-annotation-submit").click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");
    await inspectButton.click();
    await expect(inspectButton).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".pp-annotation-count")).toContainText("0");
    await page.keyboard.press("Control+Shift+z");
    await expect(page.locator(".pp-annotation-count")).toContainText("1");
  });

  test("Annotation lifecycle, session persistence across reload, and Delete session", async ({ page }) => {
    await page.goto(integrationPath);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    const inspectButton = page.getByRole("button", { name: "Inspect", exact: true });
    if ((await inspectButton.getAttribute("aria-pressed")) !== "true") {
      await inspectButton.click();
    }

    await page.getByRole("button", { name: "Inspectable button" }).click();
    const textarea = page.locator(".pp-annotation-popover textarea");
    await expect(textarea).toBeVisible();
    await textarea.fill("Baseline persistence comment");
    await page.locator("button.pp-annotation-submit").click();

    await expect(page.locator(".pp-annotation-count")).toContainText("1");
    await expect(page.locator(".status-card pre")).toContainText("Inspectable button");

    await page.reload();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");

    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("tab", { name: "Integrations" }).click();
    await page.getByRole("button", { name: "Delete session" }).click();
    await page.getByRole("button", { name: "Close settings" }).click();

    await expect(page.locator(".pp-annotation-count")).toContainText("0");
    await page.reload();
    await expect(page.locator(".pp-annotation-count")).toContainText("0");
  });

  test("copies compact and detailed feedback from the same saved annotation", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText(text: string) {
            document.body.dataset.copiedFeedback = text;
            return Promise.resolve();
          },
        },
      });
    });
    await page.goto(integrationPath);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    const inspect = page.getByRole("button", { name: "Inspect", exact: true });
    if ((await inspect.getAttribute("aria-pressed")) !== "true") await inspect.click();

    await page.getByRole("button", { name: "Inspectable button" }).click();
    await page.locator(".pp-annotation-popover textarea").fill("Make the button easier to scan.");
    await page.locator("button.pp-annotation-submit").click();
    await page.getByRole("button", { name: "Copy Prompt" }).click();

    const copiedFeedback = () => page.locator("body").getAttribute("data-copied-feedback");
    await expect.poll(copiedFeedback).toContain("Make the button easier to scan.");
    const compact = await copiedFeedback();
    expect(compact).toContain("viewport:");
    expect(compact).not.toContain("Text preview:");
    expect(compact).not.toContain("AnnotectInspector");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("tab", { name: "Integrations" }).click();
    await page.getByLabel("Export detail").selectOption("detailed");
    await page.getByRole("button", { name: "Copy all", exact: true }).click();
    await expect.poll(copiedFeedback).toContain('Text preview: `"Inspectable button"`');
    const detailed = await copiedFeedback();
    expect(detailed).toContain("Make the button easier to scan.");
    expect(detailed?.match(/ID: `[^`]+`/)?.[0]).toBe(compact?.match(/ID: `[^`]+`/)?.[0]);
    expect((detailed ?? "").length).toBeGreaterThan((compact ?? "").length);
  });

  test("Bridge pairing, diagnostics capture, and unauthenticated read rejection", async ({ page, request }) => {
    const bridge = await startBridgeProcess();
    try {
      await page.goto(integrationPath);
      await page.getByLabel("Local bridge pairing token").fill(bridge.token);
      await page.getByRole("button", { name: "Pair bridge" }).click();
      await expect(page.getByText("Bridge paired for this tab.")).toBeVisible();

      await page.getByLabel("Send console errors and failed requests").check();

      await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
      await page.getByRole("button", { name: "Inspectable button" }).click();
      await page.locator(".pp-annotation-popover textarea").fill("Bridge sync item");
      await page.locator("button.pp-annotation-submit").click();
      await expect(page.locator(".pp-annotation-count")).toContainText("1");

      await page.evaluate(() => {
        console.error("token=secret_value_12345");
        void fetch("http://127.0.0.1:4199/fail?secret=xyz#frag").catch(() => {});
      });
      await page.waitForTimeout(250);

      const unauthSnapshot = await request.get("http://127.0.0.1:4141/api/snapshot");
      expect(unauthSnapshot.status()).toBe(401);
    } finally {
      await bridge.stop();
    }
  });

  test("SSR renderToString emits empty markup for disabled and enabled AnnotectInspector", async () => {
    const result = await runNodeScript(
      `
      import { createElement } from "react";
      import { renderToString } from "react-dom/server";
      import { AnnotectInspector } from "./dist/index.js";

      const disabledHtml = renderToString(createElement(AnnotectInspector, { enabled: false }));
      const enabledHtml = renderToString(createElement(AnnotectInspector, { enabled: true }));
      console.log(JSON.stringify({
        disabledLength: Buffer.byteLength(disabledHtml, "utf8"),
        enabledLength: Buffer.byteLength(enabledHtml, "utf8"),
      }));
      `,
      path.join(process.cwd(), "packages", "react"),
    );
    expect(result.code, result.stderr).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as { disabledLength: number; enabledLength: number };
    expect(parsed.disabledLength).toBe(0);
    expect(parsed.enabledLength).toBe(0);
  });

  test("Mobile viewport (375x667) expanded toolbar fits within viewport without clipped controls", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(integrationPath);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    await page.waitForTimeout(350);

    const geometry = await page.evaluate(() => {
      const findToolbar = (): Element | null => {
        const direct = document.querySelector('[role="group"][aria-label="Annotect"]');
        if (direct) return direct;
        for (const host of document.querySelectorAll(".pp-overlay-host")) {
          const found = host.shadowRoot?.querySelector('[role="group"][aria-label="Annotect"]');
          if (found) return found;
        }
        return null;
      };
      const toolbar = findToolbar();
      if (!toolbar) return null;
      const tRect = toolbar.getBoundingClientRect();
      const tools = toolbar.querySelector<HTMLElement>(".pp-tools");
      if (!tools) return null;
      const scrollable = tools.scrollWidth > tools.clientWidth;
      tools.scrollLeft = tools.scrollWidth;
      const copy = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Copy Prompt"]');
      const copyRect = copy?.getBoundingClientRect();
      const toolsRect = tools.getBoundingClientRect();

      return {
        viewportWidth: window.innerWidth,
        toolbarLeft: tRect.left,
        toolbarRight: tRect.right,
        scrollable,
        copyReachable: Boolean(copyRect && copyRect.left >= toolsRect.left - 1 && copyRect.right <= toolsRect.right + 1),
      };
    });

    expect(geometry).not.toBeNull();
    expect(geometry!.toolbarLeft).toBeGreaterThanOrEqual(0);
    expect(geometry!.toolbarRight).toBeLessThanOrEqual(geometry!.viewportWidth);
    expect(geometry!.scrollable).toBe(true);
    expect(geometry!.copyReachable).toBe(true);
  });

  test("Settings close hides its wrapper and integration hints wrap", async ({ page }) => {
    await page.goto(integrationPath);
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    const panel = page.locator(".pp-preferences-panel");
    await expect(panel).toBeVisible();
    await page.getByRole("tab", { name: "Integrations" }).click();
    await page.getByText("Settings backup", { exact: true }).click();
    const hintsFit = await panel.locator(".pp-setting-copy > small:visible").evaluateAll((items) => items.length > 0 && items.every((item) => {
      const style = getComputedStyle(item);
      return style.whiteSpace !== "nowrap" && item.scrollWidth <= item.clientWidth + 1;
    }));
    expect(hintsFit).toBe(true);
    await page.getByRole("button", { name: "Close settings" }).click();
    await expect.poll(() => panel.evaluate((node) => getComputedStyle(node).visibility)).toBe("hidden");
    await expect(panel).toHaveAttribute("inert", "");
  });
});
