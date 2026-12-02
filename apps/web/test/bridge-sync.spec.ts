import { integrationPath, test, marketingTestOrigin } from "./fixtures/integration";
import { spawn } from "node:child_process";
import { expect, type Locator } from "@playwright/test";

const BRIDGE_BASE_URL = "http://127.0.0.1:4141";

interface BridgeProcess {
  pairingToken: string;
  readToken: string;
  stop: () => Promise<void>;
}

async function startBridgeProcess(): Promise<BridgeProcess> {
  const child = spawn(process.execPath, ["packages/cli/dist/index.js"], {
    cwd: process.cwd(),
    env: { ...process.env, ANNOTECT_ALLOWED_ORIGINS: marketingTestOrigin },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let output = "";
  const tokens = await new Promise<{ pairingToken: string; readToken: string }>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for bridge tokens. Output:\n${output}`));
    }, 10_000);

    const onChunk = (chunk: Buffer) => {
      output += chunk.toString("utf8");
      const pairingMatch = /Pairing token \(valid for 15 minutes\):\s*([^\s]+)/.exec(output);
      const readMatch = /Reader token \(valid for 60 minutes, read-only\):\s*([^\s]+)/.exec(output);
      if (pairingMatch?.[1] && readMatch?.[1]) {
        clearTimeout(timer);
        resolve({ pairingToken: pairingMatch[1], readToken: readMatch[1] });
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
    ...tokens,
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

async function readBridgeSnapshotText(readToken: string): Promise<string | null> {
  const response = await fetch(`${BRIDGE_BASE_URL}/api/snapshot`, {
    headers: { Authorization: `Bearer ${readToken}` },
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { snapshot: { textContent?: string } | null };
  return body.snapshot ? (body.snapshot.textContent ?? "") : null;
}

async function dragSelectElements(page: Parameters<typeof test>[0] extends never ? never : import("@playwright/test").Page, container: Locator) {
  const box = await container.boundingBox();
  expect(box).not.toBeNull();
  const startX = box!.x - 8;
  const startY = box!.y - 8;
  const endX = box!.x + box!.width + 8;
  const endY = box!.y + box!.height + 8;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 8 });
  await page.mouse.up();
}

test.describe("Phase 05 — Bridge snapshot synchronization and local reader authentication", () => {
  test("BUG-07: bridge stays synced across create, group, edit, undo, redo, delete, reconnect, and clear", async ({ page }) => {
    const bridge = await startBridgeProcess();
    try {
      await page.goto(integrationPath);

      await page.getByLabel("Local bridge pairing token").fill(bridge.pairingToken);
      await page.getByRole("button", { name: "Pair bridge" }).click();
      await expect(page.getByText("Bridge paired for this tab.")).toBeVisible();

      // Initially empty for local reader.
      expect(await readBridgeSnapshotText(bridge.readToken)).toBeNull();

      await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
      const inspectButton = page.getByRole("button", { name: "Inspect", exact: true });
      if ((await inspectButton.getAttribute("aria-pressed")) !== "true") {
        await inspectButton.click();
      }

      // 1. Create #1 on "Inspectable button"
      await page.getByRole("button", { name: "Inspectable button" }).click();
      await page.locator(".pp-annotation-popover textarea").fill("First note");
      await page.locator("button.pp-annotation-submit").click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("1 annotation");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Inspectable button");

      // 2. Create #2 on "Trigger failed request"
      await page.getByRole("button", { name: "Trigger failed request" }).click();
      await page.locator(".pp-annotation-popover textarea").fill("Second note");
      await page.locator("button.pp-annotation-submit").click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("2 annotations");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Trigger failed request");

      // 3. Edit #2 via marker -> bridge remains valid on "Trigger failed request"
      await page.getByRole("button", { name: "Annotation 2" }).click();
      await page.locator(".pp-annotation-popover textarea").fill("Updated second note");
      await page.locator("button.pp-annotation-submit").click();
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Trigger failed request");

      // 4a. First undo reverts the comment edit (stays at 2 annotations, bridge keeps "Trigger failed request")
      await page.getByRole("button", { name: "Undo annotation" }).click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("2 annotations");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Trigger failed request");

      // 4b. Second undo removes #2 -> BUG-07 regression: bridge must revert to "Inspectable button"!
      await page.getByRole("button", { name: "Undo annotation" }).click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("1 annotation");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Inspectable button");

      // 5. Redo #2 -> bridge updates back to "Trigger failed request"
      await page.getByRole("button", { name: "Redo annotation" }).click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("2 annotations");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Trigger failed request");

      // 6. Delete #2 directly via marker Remove button -> bridge reverts to "Inspectable button"
      await page.getByRole("button", { name: "Annotation 2" }).click();
      await page.locator("button.pp-annotation-remove").click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("1 annotation");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Inspectable button");

      // 7. Create a group/area annotation #2 covering hero heading & actions -> bridge updates to group element snapshot
      await dragSelectElements(page, page.locator(".hero-card h1"));
      await expect(page.locator(".pp-annotation-popover textarea")).toBeVisible();
      await page.locator(".pp-annotation-popover textarea").fill("Group note");
      await page.locator("button.pp-annotation-submit").click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("2 annotations");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).not.toBe("Inspectable button");

      // 8. Clear all -> bridge clears snapshot to null
      await page.getByRole("button", { name: "Clear", exact: true }).click();
      await page.locator("button.pp-clear-confirm").click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("0 annotations");
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBeNull();

      // 9. Reconnect flow: disconnect, annotate #1 offline, then re-pair bridge -> latest snapshot syncs immediately!
      await page.getByRole("button", { name: "Disconnect" }).click();
      await expect(page.getByLabel("Local bridge pairing token")).toBeVisible();

      if ((await inspectButton.getAttribute("aria-pressed")) !== "true") {
        await inspectButton.click();
      }
      await page.getByRole("button", { name: "Inspectable button" }).click();
      await page.locator(".pp-annotation-popover textarea").fill("Created while disconnected");
      await page.locator("button.pp-annotation-submit").click();
      await expect(page.locator(".pp-annotation-count .pp-status")).toHaveText("1 annotation");
      expect(await readBridgeSnapshotText(bridge.readToken)).toBeNull();

      await page.getByLabel("Local bridge pairing token").fill(bridge.pairingToken);
      await page.getByRole("button", { name: "Pair bridge" }).click();
      await expect(page.getByText("Bridge paired for this tab.")).toBeVisible();
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Inspectable button");
    } finally {
      await bridge.stop();
    }
  });

  test("Local readToken enforces read-only non-browser access, redaction, and rejects mismatched/unauthenticated calls", async ({ page }) => {
    await page.addInitScript(() => {
      let copiedText = "";
      Object.defineProperty(navigator, "clipboard", {
        value: {
          async writeText(text: string) { copiedText = text; },
          async readText() { return copiedText; },
        },
      });
    });
    const bridge = await startBridgeProcess();
    try {
      await page.goto(integrationPath);
      await page.getByLabel("Local bridge pairing token").fill(bridge.pairingToken);
      await page.getByRole("button", { name: "Pair bridge" }).click();
      await expect(page.getByText("Bridge paired for this tab.")).toBeVisible();
      await page.getByLabel("Send console errors and failed requests").check();

      await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
      await page.getByRole("button", { name: "Inspectable button" }).click();
      await page.locator(".pp-annotation-popover textarea").fill("Check export never leaks bridge creds");
      await page.locator("button.pp-annotation-submit").click();
      await expect.poll(() => readBridgeSnapshotText(bridge.readToken)).toBe("Inspectable button");

      await page.evaluate(() => {
        console.error("Authorization: Bearer top_secret_token_value_123456");
      });

      await expect.poll(async () => {
        const res = await fetch(`${BRIDGE_BASE_URL}/api/diagnostics`, {
          headers: { Authorization: `Bearer ${bridge.readToken}` },
        });
        expect(res.status).toBe(200);
        const body = (await res.json()) as { logs: Array<{ message: string }> };
        return body.logs.length;
      }).toBeGreaterThan(0);

      const diagnosticsRes = await fetch(`${BRIDGE_BASE_URL}/api/diagnostics`, {
        headers: { Authorization: `Bearer ${bridge.readToken}` },
      });
      const diagnosticsBody = (await diagnosticsRes.json()) as { logs: Array<{ message: string }> };
      expect(JSON.stringify(diagnosticsBody)).not.toContain(bridge.pairingToken);
      expect(JSON.stringify(diagnosticsBody)).not.toContain(bridge.readToken);

      // Security checks:
      const unauth = await fetch(`${BRIDGE_BASE_URL}/api/snapshot`);
      expect(unauth.status).toBe(401);

      const readerWrite = await fetch(`${BRIDGE_BASE_URL}/api/snapshot`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bridge.readToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ htmlTagName: "div", boundingRect: { x: 0, y: 0, width: 10, height: 10 }, computedStyles: {} }),
      });
      expect(readerWrite.status).toBe(403);

      const readerDelete = await fetch(`${BRIDGE_BASE_URL}/api/snapshot`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${bridge.readToken}` },
      });
      expect(readerDelete.status).toBe(403);

      const readerWithAllowedOrigin = await fetch(`${BRIDGE_BASE_URL}/api/snapshot`, {
        headers: {
          Authorization: `Bearer ${bridge.readToken}`,
          Origin: marketingTestOrigin,
        },
      });
      expect(readerWithAllowedOrigin.status).toBe(403);

      const disallowedOriginPair = await fetch(`${BRIDGE_BASE_URL}/api/pair`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bridge.pairingToken}`,
          Origin: "http://evil.example",
        },
      });
      expect(disallowedOriginPair.status).toBe(403);

      // Copy browser feedback and verify credentials are absent from exported Markdown.
      await page.getByRole("button", { name: /Copy Prompt/ }).click();
      await expect(page.getByRole("button", { name: /Copied feedback/ })).toBeVisible();
      const exportedMarkdown = await page.evaluate(() => navigator.clipboard.readText());
      expect(exportedMarkdown).toContain("Check export never leaks bridge creds");
      expect(exportedMarkdown).not.toContain(bridge.pairingToken);
      expect(exportedMarkdown).not.toContain(bridge.readToken);
    } finally {
      await bridge.stop();
    }
  });
});
