import { integrationPath, test } from "./fixtures/integration";
import { expect } from "@playwright/test";

test("Chromium runtime profile: 2,500 nodes, pointer movement, scroll, and teardown", async ({ page }) => {
  await page.goto(integrationPath);
  await page.evaluate(() => {
    const root = document.createElement("main");
    root.id = "annotect-perf-fixture";
    root.style.cssText = "display:grid;grid-template-columns:repeat(25,120px);gap:4px;height:2400px;";
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 2500; index++) {
      const button = document.createElement("button");
      button.textContent = `Profile target ${index}`;
      button.style.cssText = "height:28px";
      fragment.append(button);
    }
    root.append(fragment);
    document.body.append(root);
  });
  await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
  await expect(page.getByRole("button", { name: "Inspect", exact: true })).toHaveAttribute("aria-pressed", "true");

  const start = await page.evaluate(() => ({
    time: performance.now(),
    heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null,
  }));
  for (let index = 0; index < 40; index++) {
    await page.mouse.move(24 + (index % 20) * 125, 90 + Math.floor(index / 20) * 35);
  }
  await page.evaluate(async () => {
    for (let index = 0; index < 20; index++) window.scrollTo(0, index % 2 ? 600 : 0);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const measured = await page.evaluate((startedAt) => ({
    elapsedMs: performance.now() - startedAt,
    heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null,
  }), start.time);
  console.log("Annotect Chromium performance profile", JSON.stringify({
    nodes: 2500,
    pointerMoves: 40,
    scrollChanges: 20,
    elapsedMs: Number(measured.elapsedMs.toFixed(2)),
    heapBeforeBytes: start.heap,
    heapAfterBytes: measured.heap,
  }));
  expect(measured.elapsedMs).toBeGreaterThan(0);

  await page.evaluate(() => document.getElementById("annotect-perf-fixture")?.remove());
  await page.getByRole("button", { name: "Collapse Annotect toolbar" }).click();
  await expect(page.getByRole("button", { name: "Open Annotect toolbar" })).toBeVisible();
});
