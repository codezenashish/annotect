import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createAnnotationStore,
  createLiveElementRegistry,
  resolveAnnotationTargetState,
} from "@pageprobe/core";
import { placeMarkers, selectVisibleAnnotations } from "../dist/AnnotationLayer.js";
import {
  AnnotationPanel,
  computeAnnotationPanelStats,
  formatPanelSummary,
} from "../dist/AnnotationPanel.js";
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

function createElementMock(localName, id) {
  return {
    localName,
    id,
    children: [],
    isConnected: true,
    parentElement: null,
    assignedSlot: null,
    matches: (selector) => selector.split(", ").includes(localName),
    getRootNode: () => globalThis.document ?? null,
    scrollIntoViewCalls: 0,
    scrollIntoView() {
      this.scrollIntoViewCalls += 1;
    },
  };
}

test("InspectToolbar enables the Panel button with dialog semantics", () => {
  const markup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: 0,
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(markup, /aria-label="Panel"[^>]*aria-haspopup="dialog"/);
  assert.doesNotMatch(markup, /aria-label="Panel"[^>]*disabled=""/);
});

test("AnnotationPanel renders empty state, grouped entries, unresolved state, and bulk controls", (context) => {
  const liveNode = createElementMock("button", "save-btn");
  const missingNode = createElementMock("div", "gone-card");
  missingNode.isConnected = false;

  const mockDocument = {
    querySelectorAll: (selector) => (selector === "#save-btn" ? [liveNode] : []),
  };
  liveNode.ownerDocument = mockDocument;
  missingNode.ownerDocument = mockDocument;
  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.document;
  });

  const emptyMarkup = renderToStaticMarkup(
    createElement(AnnotationPanel, {
      id: "pp-panel",
      open: true,
      annotations: [],
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      onJump: () => {},
      onEdit: () => {},
      onDelete: () => {},
      onBulkDelete: () => {},
      onClose: () => {},
    }),
  );
  assert.match(emptyMarkup, /role="dialog"/);
  assert.match(emptyMarkup, /No saved annotations yet/);

  const registry = createLiveElementRegistry();
  const liveRef = registry.createElementReference(liveNode);
  const missingRef = registry.createElementReference(missingNode);
  registry.pruneDisconnected();

  const store = createAnnotationStore();
  store.add({
    kind: "element",
    comment: "Make label clearer",
    priority: "high",
    elements: [liveRef],
  });
  store.add({
    kind: "area",
    comment: "Fix card spacing",
    groupName: "Feature cards",
    hidden: true,
    elements: [liveRef, missingRef],
  });
  store.add({
    kind: "element",
    comment: "Removed banner target",
    elements: [missingRef],
  });

  const markup = renderToStaticMarkup(
    createElement(AnnotationPanel, {
      id: "pp-panel",
      open: true,
      annotations: store.getAnnotations(),
      liveElements: registry,
      canUndo: true,
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      onJump: () => {},
      onEdit: () => {},
      onDelete: () => {},
      onBulkDelete: () => {},
      onUndo: () => {},
      onClose: () => {},
    }),
  );

  assert.match(markup, /3 annotations · 1 group · 1 hidden · 1 unresolved/);
  assert.match(markup, /Group · 2/);
  assert.match(markup, /Show members \(2\)/);
  assert.match(markup, /1\/2 targets/);
  assert.match(markup, /Target missing/);
  assert.match(markup, /aria-label="Jump to annotation #1"/);
  assert.match(markup, /disabled=""[^>]*aria-label="Jump to annotation #3"|aria-label="Jump to annotation #3"[^>]*disabled=""/);
  assert.match(markup, /Delete selected \(0\)/);
  assert.match(markup, />Undo<\/button>/);

  registry.dispose();
});

test("panel stats, overlays, and undo stay synchronized and missing targets do not jump", (context) => {
  globalThis.DOMRectReadOnly = Rectangle;
  const liveBtn = createElementMock("button", "live-btn");
  const detachedBtn = createElementMock("button", "detached-btn");
  const mockDocument = { querySelectorAll: () => [] };
  liveBtn.ownerDocument = mockDocument;
  detachedBtn.ownerDocument = mockDocument;
  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.DOMRectReadOnly;
    delete globalThis.document;
  });

  const registry = createLiveElementRegistry();
  const store = createAnnotationStore();
  const a = store.add({
    kind: "element",
    comment: "Live button",
    elements: [registry.createElementReference(liveBtn)],
  });
  const b = store.add({
    kind: "element",
    comment: "Detached button",
    elements: [registry.createElementReference(detachedBtn)],
  });

  // Detach b's target -> resolving b returns 0 elements and jump guard refuses to scroll.
  detachedBtn.isConnected = false;
  const resolveStates = () =>
    new Map(
      store.getAnnotations().map((annotation) => [
        annotation.id,
        resolveAnnotationTargetState(annotation, registry),
      ]),
    );

  const jumpIfResolved = (annotation) => {
    const targetState = resolveAnnotationTargetState(annotation, registry);
    if (targetState.resolvedCount === 0) return false;
    targetState.resolvedElements[0].scrollIntoView();
    return true;
  };

  assert.equal(jumpIfResolved(b), false);
  assert.equal(detachedBtn.scrollIntoViewCalls, 0);
  assert.equal(liveBtn.scrollIntoViewCalls, 0);

  assert.equal(jumpIfResolved(a), true);
  assert.equal(liveBtn.scrollIntoViewCalls, 1);

  const bounds = new Map([[a.id, new Rectangle(20, 20, 100, 32)]]);
  const metrics = { viewportWidth: 800, viewportHeight: 600, markerSize: 24, markerGap: 4 };

  let stats = computeAnnotationPanelStats(store.getAnnotations(), resolveStates());
  assert.equal(formatPanelSummary(stats), "2 annotations · 1 unresolved");
  assert.equal(placeMarkers(selectVisibleAnnotations(store.getAnnotations(), true), bounds, metrics).size, 1);

  // Bulk delete both annotations from panel -> overlays and panel stats become empty.
  store.removeMany([a.id, b.id]);
  stats = computeAnnotationPanelStats(store.getAnnotations(), resolveStates());
  assert.equal(stats.total, 0);
  assert.equal(placeMarkers(selectVisibleAnnotations(store.getAnnotations(), true), bounds, metrics).size, 0);

  // Undo restores both records and overlay markers.
  store.undo();
  stats = computeAnnotationPanelStats(store.getAnnotations(), resolveStates());
  assert.equal(stats.total, 2);
  assert.equal(stats.unresolvedCount, 1);
  assert.equal(placeMarkers(selectVisibleAnnotations(store.getAnnotations(), true), bounds, metrics).size, 1);

  registry.dispose();
});
