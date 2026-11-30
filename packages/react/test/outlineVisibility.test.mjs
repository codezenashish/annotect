import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createAnnotationStore, exportFeedback } from "@pageprobe/core";
import { placeMarkers, selectVisibleAnnotations } from "../dist/AnnotationLayer.js";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import { annotationStyles } from "../dist/annotationStyles.js";
import { ClearDialog } from "../dist/ClearDialog.js";
import { InspectToolbar } from "../dist/InspectToolbar.js";
import { SettingsPanel } from "../dist/SettingsPanel.js";

class Rectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
}

const baseAppearance = { "data-theme": "dark", "data-accent": "azure" };
const basePreferences = {
  theme: "dark",
  accent: "Azure",
  showOutline: true,
  showTooltip: true,
  animationScope: "page",
  pauseVideos: true,
};

const baseToolbarProps = {
  isInspecting: true,
  appearance: baseAppearance,
  preferences: basePreferences,
  integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
  onPreferencesChange: () => {},
  onInspectChange: () => {},
  onNavigate: () => {},
  onSelectTarget: () => {},
  onCopyAll: () => {},
};

test("InspectToolbar renders global Eye / Eye Off toggle without disabling data actions while hidden", () => {
  const visibleMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      ...baseToolbarProps,
      annotationCount: 2,
      outlinesVisible: true,
      hiddenAnnotationCount: 1,
      onOutlinesVisibleChange: () => {},
    }),
  );
  assert.match(visibleMarkup, /aria-label="Hide outlines"/);
  assert.match(visibleMarkup, /aria-label="Hide outlines"[^>]*aria-pressed="false"/);
  assert.match(visibleMarkup, /aria-description="1 annotation hidden individually"/);
  assert.match(visibleMarkup, />2 annotations</);

  const hiddenMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      ...baseToolbarProps,
      annotationCount: 2,
      outlinesVisible: false,
      hiddenAnnotationCount: 1,
      onOutlinesVisibleChange: () => {},
    }),
  );
  assert.match(hiddenMarkup, /aria-label="Show outlines"/);
  assert.match(hiddenMarkup, /aria-label="Show outlines"[^>]*data-active="true"[^>]*aria-pressed="true"/);
  assert.match(hiddenMarkup, />2 annotations</);
  assert.doesNotMatch(hiddenMarkup, /aria-label="Copy Prompt"[^>]*disabled=""/);
  assert.doesNotMatch(hiddenMarkup, /aria-label="Clear"[^>]*disabled=""/);
});

test("AnnotationPopover renders per-annotation visibility toggle only for saved annotations", () => {
  const draftMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      initialComment: "",
      onSave: () => {},
      onCancel: () => {},
    }),
  );
  assert.doesNotMatch(draftMarkup, /pp-annotation-visibility/);

  const visibleEditMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      number: 1,
      initialComment: "Adjust padding",
      isHidden: false,
      onToggleHidden: () => {},
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );
  assert.match(visibleEditMarkup, /aria-label="Hide annotation outline"[^>]*aria-pressed="false"/);

  const hiddenEditMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      number: 1,
      initialComment: "Adjust padding",
      isHidden: true,
      onToggleHidden: () => {},
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );
  assert.match(hiddenEditMarkup, /aria-label="Show annotation outline"[^>]*aria-pressed="true"/);
});

test("SettingsPanel and ClearDialog reflect outline visibility and recovery controls", () => {
  const settingsMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings",
      open: true,
      anchor: { current: null },
      trigger: { current: null },
      appearance: baseAppearance,
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      outlinesVisible: false,
      hiddenAnnotationCount: 2,
      onOutlinesVisibleChange: () => {},
      onShowAllHidden: () => {},
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.match(settingsMarkup, /aria-checked="false"[^>]*aria-label="Saved outlines"/);
  assert.match(settingsMarkup, />Show 2 hidden annotations</);

  const store = createAnnotationStore();
  store.add({
    kind: "element",
    comment: "Hidden button feedback",
    hidden: true,
    elements: [{ refKey: "el-1", label: "button.save", locator: { selector: "button.save", tagName: "button" } }],
  });

  const clearMarkup = renderToStaticMarkup(
    createElement(ClearDialog, {
      id: "pp-clear",
      open: true,
      annotations: store.getAnnotations(),
      anchor: { current: null },
      trigger: { current: null },
      appearance: baseAppearance,
      onConfirm: () => {},
      onClose: () => {},
    }),
  );
  assert.match(clearMarkup, /pp-clear-item-badge">Hidden</);
  assert.match(clearMarkup, /Hidden button feedback/);
});

test("hiding outlines removes markers without deleting data or exports and restores updated geometry when shown", (context) => {
  globalThis.DOMRectReadOnly = Rectangle;
  context.after(() => {
    delete globalThis.DOMRectReadOnly;
  });

  let seq = 1;
  const store = createAnnotationStore({ createId: () => `vis-${seq++}` });
  const first = store.add({
    kind: "element",
    comment: "Keep primary CTA visible in exports",
    elements: [{ refKey: "el-1", label: "button.primary", locator: { selector: "button.primary", tagName: "button" } }],
  });
  const second = store.add({
    kind: "element",
    comment: "Align secondary action",
    elements: [{ refKey: "el-2", label: "button.secondary", locator: { selector: "button.secondary", tagName: "button" } }],
  });

  const metrics = { viewportWidth: 1000, viewportHeight: 800, markerSize: 24, markerGap: 4 };
  const initialBounds = new Map([
    [first.id, new Rectangle(100, 100, 120, 40)],
    [second.id, new Rectangle(100, 100, 120, 40)],
  ]);

  // Both annotations visible: second marker shifts away from first to avoid overlap.
  let visible = selectVisibleAnnotations(store.getAnnotations(), true);
  let markers = placeMarkers(visible, initialBounds, metrics);
  assert.equal(markers.size, 2);
  assert.notEqual(markers.get(second.id)?.left, markers.get(first.id)?.left);

  // Per-annotation hide: first marker is omitted, second sits at exact primary corner without displacement.
  store.update(first.id, { hidden: true });
  visible = selectVisibleAnnotations(store.getAnnotations(), true);
  markers = placeMarkers(visible, initialBounds, metrics);
  assert.deepEqual(visible.map((item) => item.id), [second.id]);
  assert.deepEqual([...markers.keys()], [second.id]);
  assert.equal(markers.get(second.id)?.left, 96);
  assert.equal(store.getCount(), 2);

  // Global hide: zero markers rendered while annotation layer stays pointer-events: none.
  visible = selectVisibleAnnotations(store.getAnnotations(), false);
  markers = placeMarkers(visible, initialBounds, metrics);
  assert.equal(markers.size, 0);
  assert.match(annotationStyles, /\.pp-annotation-layer\s*\{[^}]*pointer-events:\s*none;/);

  // Export eligibility and data are fully preserved while hidden.
  const exported = exportFeedback(store.getAnnotations(), { format: "json", route: "https://example.test/ui" });
  assert.equal(exported.document.totalAnnotations, 2);
  assert.equal(exported.document.annotations[0].hidden, true);
  assert.equal(exported.document.annotations[0].comment, "Keep primary CTA visible in exports");

  // While hidden, target moves/scrolls to a new position; showing restores current geometry.
  store.showAll();
  const scrolledBounds = new Map([
    [first.id, new Rectangle(320, 240, 120, 40)],
    [second.id, new Rectangle(520, 240, 120, 40)],
  ]);
  visible = selectVisibleAnnotations(store.getAnnotations(), true);
  markers = placeMarkers(visible, scrolledBounds, metrics);
  assert.equal(markers.size, 2);
  assert.equal(markers.get(first.id)?.left, 316);
  assert.equal(markers.get(first.id)?.top, 232);
  assert.equal(markers.get(second.id)?.left, 516);
});
