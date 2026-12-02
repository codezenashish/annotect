import { expect, test, type Locator } from "@playwright/test";

function overlaysAtToolbarUpdate(toolbarControl: Locator, value: string, attribute?: string) {
  return toolbarControl.evaluate((control, { value, attribute }) => new Promise<{ markers: number; outlines: number }>((resolve) => {
    const observer = new MutationObserver(check);
    observer.observe(control, { attributes: true, childList: true, characterData: true, subtree: true });

    function check() {
      if ((attribute ? control.getAttribute(attribute) : control.textContent) !== value) return;
      observer.disconnect();
      const root = Array.from(document.querySelectorAll(".pp-overlay-host"))
        .map((host) => host.shadowRoot)
        .find((shadowRoot) => shadowRoot?.querySelector(".pp-annotation-layer"));
      resolve({
        markers: root?.querySelectorAll(".pp-annotation-marker").length ?? 0,
        outlines: root?.querySelectorAll(".pp-annotation-outlines :is(.pp-inspection-outline, .pp-annotation-area)").length ?? 0,
      });
    }
    check();
  }), { value, attribute });
}

for (const kind of ["element", "area"] as const) {
  test(`hides, restores, and removes a saved ${kind} annotation on the marketing site`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          async writeText(text: string) { document.documentElement.dataset.feedback = text; },
        },
      });
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Open Annotect toolbar" }).click();
    const heading = page.getByRole("heading", { name: "Annotect", exact: true });
    const editor = page.locator(".pp-annotation-popover");
    const markers = page.locator(".pp-annotation-marker");
    const outlines = page.locator(".pp-annotation-outlines :is(.pp-inspection-outline, .pp-annotation-area)");
    const feedback = page.locator("html");
    const count = page.locator(".pp-annotation-count .pp-status");

    if (kind === "element") {
      await heading.click();
    } else {
      const title = (await heading.boundingBox())!;
      const description = (await page.locator("#overview p").first().boundingBox())!;
      await page.mouse.move(title.x + 4, title.y + 4);
      await page.mouse.down();
      await page.mouse.move(description.x + description.width - 4, description.y + description.height - 4, { steps: 8 });
      await page.mouse.up();
      await expect(editor.locator(".pp-annotation-members li").nth(1)).toBeVisible();
    }
    await editor.getByRole("textbox", { name: "Feedback" }).fill("Marketing visibility regression");
    await editor.getByRole("button", { name: "Add annotation" }).click();
    await markers.click();
    await expect(outlines.first()).toBeVisible();
    const globalEye = page.getByRole("button", { name: "Hide outlines", exact: true });
    const [overlaysOnHide] = await Promise.all([
      overlaysAtToolbarUpdate(globalEye, "true", "aria-pressed"),
      globalEye.click(),
    ]);
    expect(overlaysOnHide).toEqual({ markers: 0, outlines: 0 });
    await page.getByRole("button", { name: "Show outlines", exact: true }).click();
    await markers.click();

    await editor.getByRole("button", { name: "Hide annotation outline" }).click();
    await expect(markers).toHaveCount(0);
    await expect(outlines).toHaveCount(0);
    await expect(count).toHaveText("1 annotation");
    await page.getByRole("button", { name: /Copy Prompt/ }).click();
    await expect(feedback).toHaveAttribute("data-feedback", /Marketing visibility regression/);

    await editor.getByRole("button", { name: "Show annotation outline" }).click();
    await expect(markers).toHaveCount(1);
    await expect(outlines.first()).toBeVisible();
    const [overlaysOnRemoval] = await Promise.all([
      overlaysAtToolbarUpdate(count, "0 annotations"),
      editor.getByRole("button", { name: "Remove", exact: true }).click(),
    ]);
    expect(overlaysOnRemoval).toEqual({ markers: 0, outlines: 0 });
    await expect(markers).toHaveCount(0);
    await expect(outlines).toHaveCount(0);
    await expect(count).toHaveText("0 annotations");
    await expect(page.getByRole("button", { name: /Copy Prompt|Copied feedback/ })).toBeDisabled();

    await page.getByRole("button", { name: "Undo annotation" }).click();
    await page.getByRole("heading", { name: "Try Annotect", exact: true }).click();
    await editor.getByRole("textbox", { name: "Feedback" }).fill("Keep this feedback");
    await editor.getByRole("button", { name: "Add annotation" }).click();
    await expect(count).toHaveText("2 annotations");
    await page.getByRole("button", { name: /^Edit annotation 1 on / }).click();
    await editor.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(count).toHaveText("1 annotation");
    await expect(markers).toHaveCount(1);
    await page.getByRole("button", { name: "Copy Prompt" }).click();
    await expect(feedback).toHaveAttribute("data-feedback", /Keep this feedback/);
    await expect(feedback).not.toHaveAttribute("data-feedback", /Marketing visibility regression/);
  });
}
