import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createAnnotationStore } from "@pageprobe/core";
import { placeMarkers } from "../dist/AnnotationLayer.js";
import { ClearDialog, resolveClearActionLabel } from "../dist/ClearDialog.js";
import { InspectToolbar } from "../dist/InspectToolbar.js";

class Rectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
}

const basePreferences = {
  theme: "dark",
  accent: "Azure",
  showOutline: true,
  showTooltip: true,
  animationScope: "page",
  pauseVideos: true,
};

test("InspectToolbar disables Clear when empty and enables it when annotations exist", () => {
  const emptyMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: 0,
      annotations: [],
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(emptyMarkup, /aria-label="Clear"[^>]*disabled=""/);

  const populatedMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: 1,
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.doesNotMatch(populatedMarkup, /aria-label="Clear"[^>]*disabled=""/);
});

test("ClearDialog renders clear-all confirmation and selective removal labels", () => {
  assert.equal(resolveClearActionLabel(0, 3), "Clear selected");
  assert.equal(resolveClearActionLabel(2, 3), "Clear selected (2)");
  assert.equal(resolveClearActionLabel(3, 3), "Clear all (3)");
  assert.equal(resolveClearActionLabel(1, 1), "Clear 1 annotation");

  const store = createAnnotationStore();
  store.add({
    kind: "element",
    comment: "Increase spacing",
    elements: [{ refKey: "el-1", label: "button.save", locator: { selector: "button.save", tagName: "button" } }],
  });
  store.add({
    kind: "area",
    comment: "Align icons",
    groupName: "Card header",
    elements: [{ refKey: "el-2", label: "svg.icon", locator: { selector: "svg.icon", tagName: "svg" } }],
  });

  const markup = renderToStaticMarkup(
    createElement(ClearDialog, {
      id: "pp-clear",
      open: true,
      annotations: store.getAnnotations(),
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      onConfirm: () => {},
      onClose: () => {},
    }),
  );

  assert.match(markup, /role="alertdialog"/);
  assert.match(markup, /Clear annotations/);
  assert.match(markup, /2 of 2 selected/);
  assert.match(markup, /Increase spacing/);
  assert.match(markup, /Card header/);
  assert.match(markup, />Cancel<\/button>/);
  assert.match(markup, />Clear all \(2\)<\/button>/);
});

test("clear, selective clear, cancel, and undo keep markers, counts, and exports synchronized", (context) => {
  globalThis.DOMRectReadOnly = Rectangle;
  context.after(() => {
    delete globalThis.DOMRectReadOnly;
  });

  let seq = 1;
  const store = createAnnotationStore({ createId: () => `c-${seq++}` });
  const a = store.add({
    kind: "element",
    comment: "Alpha comment",
    elements: [{ refKey: "el-a", label: "button.a", locator: { selector: "button.a", tagName: "button" } }],
  });
  const b = store.add({
    kind: "element",
    comment: "Beta comment",
    elements: [{ refKey: "el-b", label: "button.b", locator: { selector: "button.b", tagName: "button" } }],
  });

  const bounds = new Map([
    [a.id, new Rectangle(40, 40, 80, 30)],
    [b.id, new Rectangle(160, 40, 80, 30)],
  ]);
  const metrics = { viewportWidth: 800, viewportHeight: 600, markerSize: 24, markerGap: 4 };

  // Canceling clear preserves everything.
  assert.equal(store.getCount(), 2);
  assert.equal(placeMarkers(store.getAnnotations(), bounds, metrics).size, 2);

  // Selective clear removes only selected annotation from serialized exports and markers.
  store.removeMany([a.id]);
  assert.equal(store.getCount(), 1);
  assert.deepEqual(store.serialize().annotations.map((item) => item.id), [b.id]);
  assert.deepEqual([...placeMarkers(store.getAnnotations(), bounds, metrics).keys()], [b.id]);

  // Undo selective clear restores original ID and comment.
  store.undo();
  assert.equal(store.getCount(), 2);
  assert.equal(store.getAnnotation(a.id)?.comment, "Alpha comment");
  assert.equal(placeMarkers(store.getAnnotations(), bounds, metrics).size, 2);

  // Clear all removes everything from exports and markers; undo restores all IDs and comments.
  store.clear();
  assert.equal(store.getCount(), 0);
  assert.deepEqual(store.serialize().annotations, []);
  assert.equal(placeMarkers(store.getAnnotations(), bounds, metrics).size, 0);

  store.undo();
  assert.equal(store.getCount(), 2);
  assert.deepEqual(
    store.serialize().annotations.map(({ id, comment }) => ({ id, comment })),
    [
      { id: "c-1", comment: "Alpha comment" },
      { id: "c-2", comment: "Beta comment" },
    ],
  );
  assert.equal(placeMarkers(store.getAnnotations(), bounds, metrics).size, 2);
});
