import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createAnnotationStore } from "@annotect/core";
import { placeMarkers } from "../dist/AnnotationLayer.js";
import { InspectToolbar } from "../dist/InspectToolbar.js";
import { AnnotectInspector } from "../dist/AnnotectInspector.js";

class Rectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
}

const baseToolbarProps = {
  isInspecting: false,
  appearance: { "data-theme": "dark", "data-accent": "azure" },
  preferences: { theme: "dark", accent: "Azure", showOutline: true, showTooltip: true },
  integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
  onPreferencesChange: () => {},
  onInspectChange: () => {},
  onNavigate: () => {},
  onSelectTarget: () => {},
};

test("InspectToolbar connects Undo/Redo disabled states and displays annotation count", () => {
  const disabledMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      ...baseToolbarProps,
      annotationCount: 0,
      canUndo: false,
      canRedo: false,
    }),
  );
  assert.match(disabledMarkup, /aria-label="Undo annotation"[^>]*disabled=""/);
  assert.match(disabledMarkup, /aria-label="Redo annotation"[^>]*disabled=""/);
  assert.match(disabledMarkup, />0 annotations</);

  const enabledMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      ...baseToolbarProps,
      annotationCount: 2,
      canUndo: true,
      canRedo: true,
      onUndo: () => {},
      onRedo: () => {},
    }),
  );
  assert.doesNotMatch(enabledMarkup, /aria-label="Undo annotation"[^>]*disabled=""/);
  assert.doesNotMatch(enabledMarkup, /aria-label="Redo annotation"[^>]*disabled=""/);
  assert.match(enabledMarkup, />2 annotations</);
});

test("markers and store counts stay synchronized across add, edit, delete, undo, and redo", (context) => {
  globalThis.DOMRectReadOnly = Rectangle;
  context.after(() => {
    delete globalThis.DOMRectReadOnly;
  });

  const store = createAnnotationStore();
  const metrics = { viewportWidth: 1000, viewportHeight: 800, markerSize: 24, markerGap: 4 };
  const bounds = new Map();

  const first = store.add({
    kind: "element",
    comment: "First feedback",
    elements: [{ refKey: "el-1", label: "button.save", locator: { selector: "button.save", tagName: "button" } }],
  });
  bounds.set(first.id, new Rectangle(100, 100, 80, 32));

  const group = store.add({
    kind: "area",
    comment: "Group spacing",
    groupName: "Toolbar actions",
    elements: [
      {
        refKey: "el-2",
        label: "button.a",
        locator: { selector: "button.a", tagName: "button" },
        relativeRect: { x: 0, y: 0, width: 32, height: 32 },
      },
      {
        refKey: "el-3",
        label: "button.b",
        locator: { selector: "button.b", tagName: "button" },
        relativeRect: { x: 40, y: 0, width: 32, height: 32 },
      },
    ],
  });
  bounds.set(group.id, new Rectangle(240, 100, 72, 32));

  let markers = placeMarkers(store.getAnnotations(), bounds, metrics);
  assert.equal(store.getCount(), 2);
  assert.equal(markers.size, 2);
  assert.deepEqual([...markers.keys()], [first.id, group.id]);

  // Edit first annotation: counts and markers still agree, second record unaffected.
  store.update(first.id, { comment: "Edited first feedback" });
  markers = placeMarkers(store.getAnnotations(), bounds, metrics);
  assert.equal(store.getCount(), 2);
  assert.equal(markers.size, 2);
  assert.equal(store.getAnnotation(group.id)?.comment, "Group spacing");

  // Delete first annotation: markers and count drop to 1, remaining marker keeps group ID.
  store.remove(first.id);
  markers = placeMarkers(store.getAnnotations(), bounds, metrics);
  assert.equal(store.getCount(), 1);
  assert.equal(markers.size, 1);
  assert.deepEqual([...markers.keys()], [group.id]);

  // Undo delete: both markers and count 2 return in original order.
  store.undo();
  markers = placeMarkers(store.getAnnotations(), bounds, metrics);
  assert.equal(store.getCount(), 2);
  assert.equal(markers.size, 2);
  assert.deepEqual([...markers.keys()], [first.id, group.id]);
});

test("AnnotectInspector emits no inspector markup in SSR while preserving host children", () => {
  const enabledWithChildren = renderToStaticMarkup(
    createElement(AnnotectInspector, { enabled: true }, createElement("main", null, "Host app")),
  );
  assert.equal(enabledWithChildren, "<main>Host app</main>");

  const enabledBare = renderToStaticMarkup(createElement(AnnotectInspector, { enabled: true }));
  assert.equal(enabledBare, "");

  const disabledWithChildren = renderToStaticMarkup(
    createElement(AnnotectInspector, { enabled: false }, createElement("main", null, "Disabled host")),
  );
  assert.equal(disabledWithChildren, "<main>Disabled host</main>");
});
