import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";

const REACT_ENTRY_FS_URL = `/@fs/${path.resolve(process.cwd(), "packages/react/dist/index.js")}`;

async function ensureInspectOn(scope: Page | Locator) {
  const inspectBtn = scope.getByRole("button", { name: "Inspect", exact: true });
  await expect(inspectBtn).toBeVisible();
  if ((await inspectBtn.getAttribute("aria-pressed")) !== "true") {
    await inspectBtn.click();
  }
  await expect(inspectBtn).toHaveAttribute("aria-pressed", "true");
}

async function openToolbarAndEnsureInspect(scope: Page | Locator) {
  await scope.getByRole("button", { name: "Open PageProbe toolbar" }).click();
  await ensureInspectOn(scope);
}

test.describe("Phase 04 — Annotation state, BUG-05 refKey collisions, and session persistence", () => {
  test("BUG-05: restored el-1 never resolves to a replaced DOM element and new annotations avoid refKey collisions across reload", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem("e2e-bug05-seeded")) {
        window.localStorage.clear();
        window.sessionStorage.clear();
        window.sessionStorage.setItem("e2e-bug05-seeded", "1");
      }
      const mode = window.sessionStorage.getItem("e2e-dom-phase") ?? "before";
      window.addEventListener("DOMContentLoaded", () => {
        const container = document.createElement("div");
        container.id = "bug05-host";
        container.style.cssText = "padding:16px;margin:16px;border:1px solid #444;";
        const btn = document.createElement("button");
        btn.type = "button";
        if (mode === "before") {
          btn.className = "old-cta";
          btn.textContent = "Old primary action";
        } else {
          btn.className = "new-cta";
          btn.textContent = "Replaced secondary action";
        }
        container.appendChild(btn);
        document.body.appendChild(container);
      });
    });

    await page.goto("/");
    await openToolbarAndEnsureInspect(page);

    // Seed a restored persisted session whose #1 references the "before" element with legacy key "el-1".
    await page.locator("#bug05-host button.old-cta").click();
    await page.locator(".pp-annotation-popover textarea").fill("Restored old target note");
    await page.locator("button.pp-annotation-submit").click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");

    // Force its persisted refKey to legacy "el-1" to simulate sessions from older builds or another instance,
    // and switch DOM phase so reload renders a brand new <button> at the exact same #bug05-host slot.
    await page.evaluate(() => {
      const storageKey = Object.keys(window.localStorage).find((k) => k.startsWith("pageprobe.annotations.v1:"));
      if (!storageKey) throw new Error(`Missing pageprobe.annotations.v1 key. Keys: ${Object.keys(window.localStorage).join(", ")}`);
      const envelope = JSON.parse(window.localStorage.getItem(storageKey)!);
      envelope.store.annotations[0].elements[0].refKey = "el-1";
      window.localStorage.setItem(storageKey, JSON.stringify(envelope));
      window.sessionStorage.setItem("e2e-dom-phase", "after");
    });

    await page.reload();
    await openToolbarAndEnsureInspect(page);
    await expect(page.locator(".pp-annotation-count")).toContainText("1");

    // Replaced button must NOT receive restored marker #1 (restored #1 stays unresolved).
    await expect(page.locator(".pp-annotation-marker")).toHaveCount(0);

    // Annotate the replacement button after reload.
    await page.locator("#bug05-host button.new-cta").click();
    await page.locator(".pp-annotation-popover textarea").fill("Fresh replacement note");
    await page.locator("button.pp-annotation-submit").click();
    await expect(page.locator(".pp-annotation-count")).toContainText("2");

    // Verify stored annotation #2 received a non-colliding refKey and #1 remained distinct and unresolved.
    const storedAnnotations = await page.evaluate(() => {
      const storageKey = Object.keys(window.localStorage).find((k) => k.startsWith("pageprobe.annotations.v1:"))!;
      const envelope = JSON.parse(window.localStorage.getItem(storageKey)!);
      return envelope.store.annotations;
    });
    expect(storedAnnotations).toHaveLength(2);
    expect(storedAnnotations[0].elements[0].refKey).toBe("el-1");
    expect(storedAnnotations[1].elements[0].refKey).not.toBe("el-1");
    expect(storedAnnotations[1].number).toBe(2);

    // Only marker #2 should render in the live overlay (marker #1 stays unresolved, not hijacked onto new-cta).
    await expect(page.locator(".pp-annotation-marker")).toHaveCount(1);
    await expect(page.locator(".pp-annotation-marker")).toContainText("2");

    // Open Panel to verify #1 shows Target missing (unresolved) while #2 is resolved.
    await page.getByRole("button", { name: "Panel" }).click();
    const savedList = page.getByRole("list", { name: "Saved annotations" });
    await expect(savedList.locator('.pp-panel-item[data-status="unresolved"]')).toContainText("Target missing");
    await expect(savedList.locator(".pp-panel-item-comment", { hasText: "Restored old target note" })).toBeVisible();
    await expect(savedList.locator(".pp-panel-item-comment", { hasText: "Fresh replacement note" })).toBeVisible();

    // Close Panel, edit #2 via clicking its marker.
    await page.keyboard.press("Escape");
    await page.locator(".pp-annotation-marker").first().click();
    const editBox = page.locator(".pp-annotation-popover textarea");
    await expect(editBox).toBeVisible();
    await editBox.fill("Updated replacement note");
    await page.locator("button.pp-annotation-submit").click();

    // Undo -> reverts #2 comment, then Redo -> restores updated #2 comment.
    await page.getByRole("button", { name: "Undo annotation" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("2");
    await page.getByRole("button", { name: "Redo annotation" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("2");

    // Delete #1 from Panel, verify Undo restores it, then Redo removes it cleanly before reload.
    await page.getByRole("button", { name: "Panel" }).click();
    await savedList.getByRole("button", { name: "Delete annotation #1" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Undo annotation" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("2");
    await page.getByRole("button", { name: "Redo annotation" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");

    await page.reload();
    await page.getByRole("button", { name: "Open PageProbe toolbar" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");
    await page.getByRole("button", { name: "Panel" }).click();
    await expect(page.getByRole("list", { name: "Saved annotations" }).locator(".pp-panel-item-comment", { hasText: "Updated replacement note" })).toBeVisible();
  });

  test("marquee group annotation preserves groupName across reload", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.reload();

    await openToolbarAndEnsureInspect(page);

    const actionsBox = await page.locator(".actions").boundingBox();
    expect(actionsBox).not.toBeNull();

    // Drag across both buttons inside .actions to create an area/group selection.
    await page.mouse.move(actionsBox!.x + 2, actionsBox!.y + 2);
    await page.mouse.down();
    await page.mouse.move(actionsBox!.x + actionsBox!.width - 2, actionsBox!.y + actionsBox!.height - 2, { steps: 10 });
    await page.mouse.up();

    const groupInput = page.locator('.pp-annotation-popover input[placeholder*="group" i], .pp-annotation-popover input[aria-label*="group" i]');
    await expect(groupInput).toBeVisible();
    await groupInput.fill("Hero Actions Group");
    await page.locator(".pp-annotation-popover textarea").fill("Align hero CTA spacing");
    await page.locator("button.pp-annotation-submit").click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");

    await page.reload();
    await page.getByRole("button", { name: "Open PageProbe toolbar" }).click();
    await expect(page.locator(".pp-annotation-count")).toContainText("1");
    await page.getByRole("button", { name: "Panel" }).click();
    await expect(page.getByText("Hero Actions Group")).toBeVisible();
    await expect(page.getByText("Align hero CTA spacing")).toBeVisible();
  });

  test("corrupt payload, TTL expiry, and QuotaExceededError degrade gracefully in real Chromium", async ({ page }) => {
    // 1. Corrupt localStorage entry recovers cleanly without crash.
    await page.addInitScript(() => {
      const storageKey = "pageprobe.annotations.v1:default:corrupt-e2e-session";
      window.sessionStorage.setItem("pageprobe.session.v1:default", "corrupt-e2e-session");
      window.localStorage.setItem(storageKey, "{corrupt-json-payload");
    });

    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.locator(".pp-annotation-count")).toContainText("0");

    // 2. Expired TTL payload is cleared cleanly on load.
    await page.evaluate(() => {
      const sessionKey = Object.keys(window.sessionStorage).find((k) => k.startsWith("pageprobe.session.v1:"))!;
      const sessionId = window.sessionStorage.getItem(sessionKey)!;
      const projectSegment = sessionKey.slice("pageprobe.session.v1:".length);
      const key = `pageprobe.annotations.v1:${projectSegment}:${sessionId}`;
      window.localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 1,
          projectId: window.location.origin,
          sessionId,
          savedAt: 1000,
          expiresAt: 2000,
          store: {
            version: 1,
            annotations: [
              {
                id: "expired-1",
                number: 1,
                kind: "element",
                comment: "Should expire",
                elements: [{ refKey: "el-exp", label: "button", locator: { selector: "button", tagName: "button" } }],
                createdAt: 1000,
                updatedAt: 1000,
              },
            ],
          },
        }),
      );
    });
    await page.reload();
    await expect(page.locator(".pp-annotation-count")).toContainText("0");

    // 3. QuotaExceededError on storage write surfaces status banner and keeps annotation active in memory.
    await page.evaluate(() => {
      const origSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (String(key).startsWith("pageprobe.annotations.v1:")) {
          const err = new Error("QuotaExceededError");
          err.name = "QuotaExceededError";
          throw err;
        }
        return origSetItem.call(this, key, value);
      };
    });

    await openToolbarAndEnsureInspect(page);
    await page.getByRole("button", { name: "Inspectable button" }).click();
    await page.locator(".pp-annotation-popover textarea").fill("In memory despite quota error");
    await page.locator("button.pp-annotation-submit").click();

    await expect(page.locator(".pp-annotation-count")).toContainText("1");
    await expect(page.getByText(/Browser storage quota exceeded; annotations remain active in memory\./).first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("dynamic projectKey and persistence prop transitions isolate state across projects in StrictMode", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.locator('[role="group"][aria-label="PageProbe"]')).toHaveCount(1);
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });

    const mounted = await page.evaluate(async (reactEntryUrl: string) => {
      const [ReactMod, ReactDomClient, VisorMod] = await Promise.all([
        import("/node_modules/.vite/deps/react.js"),
        import("/node_modules/.vite/deps/react-dom_client.js"),
        import(reactEntryUrl),
      ]);
      const React = ReactMod.default ?? ReactMod;
      const createRoot = ReactDomClient.createRoot ?? ReactDomClient.default?.createRoot;
      const PageProbe = VisorMod.PageProbe;
      if (typeof PageProbe !== "function") return false;

      const host = document.createElement("div");
      host.id = "pp-project-switch-host";
      document.body.appendChild(host);

      const targetBtn = document.createElement("button");
      targetBtn.id = "project-switch-target";
      targetBtn.type = "button";
      targetBtn.textContent = "Switch test button";
      targetBtn.style.cssText = "position:fixed;top:24px;left:24px;";
      document.body.appendChild(targetBtn);

      const root = createRoot(host);
      let currentProps: { projectKey: string; persistence: boolean } = {
        projectKey: "proj-alpha",
        persistence: true,
      };

      const renderCurrent = () => {
        root.render(
          React.createElement(
            React.StrictMode,
            null,
            React.createElement(PageProbe, {
              enabled: true,
              projectKey: currentProps.projectKey,
              persistence: currentProps.persistence,
            }),
          ),
        );
      };

      (window as unknown as Record<string, unknown>).__updateProbeProps = (next: Partial<typeof currentProps>) => {
        currentProps = { ...currentProps, ...next };
        renderCurrent();
      };
      (window as unknown as Record<string, unknown>).__unmountProbe = () => {
        root.unmount();
      };

      renderCurrent();
      return true;
    }, REACT_ENTRY_FS_URL);
    expect(mounted).toBe(true);

    const scopedHost = page.locator('[role="group"][aria-label="PageProbe"]').nth(1);
    await expect(scopedHost).toBeVisible();
    await openToolbarAndEnsureInspect(scopedHost);
    await page.locator("#project-switch-target").click();
    await page.locator(".pp-annotation-popover textarea").fill("Alpha only note");
    await page.locator("button.pp-annotation-submit").click();
    await expect(scopedHost.locator(".pp-annotation-count")).toContainText("1");

    // Switch dynamically to proj-beta -> must reset store cleanly without leaking Alpha annotations.
    await page.evaluate(() => {
      (window as unknown as { __updateProbeProps: (p: { projectKey: string }) => void }).__updateProbeProps({
        projectKey: "proj-beta",
      });
    });
    await expect(scopedHost.locator(".pp-annotation-count")).toContainText("0");

    // Add Beta note under proj-beta.
    await ensureInspectOn(scopedHost);
    await page.locator("#project-switch-target").click();
    await page.locator(".pp-annotation-popover textarea").fill("Beta only note");
    await page.locator("button.pp-annotation-submit").click();
    await expect(scopedHost.locator(".pp-annotation-count")).toContainText("1");

    // Toggle persistence off -> keeps in-memory annotation, then toggle back on -> restores saved Beta annotation.
    await page.evaluate(() => {
      (window as unknown as { __updateProbeProps: (p: { persistence: boolean }) => void }).__updateProbeProps({
        persistence: false,
      });
    });
    await expect(scopedHost.locator(".pp-annotation-count")).toContainText("1");

    await page.evaluate(() => {
      (window as unknown as { __updateProbeProps: (p: { persistence: boolean }) => void }).__updateProbeProps({
        persistence: true,
      });
    });
    await expect(scopedHost.locator(".pp-annotation-count")).toContainText("1");

    // Switch back to proj-alpha -> must restore "Alpha only note" isolated from Beta.
    await page.evaluate(() => {
      (window as unknown as { __updateProbeProps: (p: { projectKey: string }) => void }).__updateProbeProps({
        projectKey: "proj-alpha",
      });
    });
    await expect(scopedHost.locator(".pp-annotation-count")).toContainText("1");
    await scopedHost.getByRole("button", { name: "Panel" }).click();
    await expect(page.getByText("Alpha only note")).toBeVisible();
    await expect(page.getByText("Beta only note")).toHaveCount(0);

    await page.evaluate(() => {
      (window as unknown as { __unmountProbe: () => void }).__unmountProbe();
    });
    expect(pageErrors).toEqual([]);
  });
});
