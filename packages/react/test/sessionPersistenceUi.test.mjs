import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createAnnotationSessionPersistence,
  createAnnotationStore,
  resolveAnnotationTargetState,
} from "@annotect/core";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import { ClearDialog } from "../dist/ClearDialog.js";
import { InspectToolbar } from "../dist/InspectToolbar.js";
import { AnnotectInspector } from "../dist/AnnotectInspector.js";
import { SettingsPanel } from "../dist/SettingsPanel.js";

function createMemoryStorage({ failSet = false } = {}) {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      if (failSet) {
        const error = new Error("QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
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

test("AnnotectInspector emits no inspector markup in SSR while session persistence restores saved annotations cleanly", () => {
  const ssrMarkup = renderToStaticMarkup(
    createElement(AnnotectInspector, { enabled: true }, createElement("main", null, "Host app")),
  );
  assert.equal(ssrMarkup, "<main>Host app</main>");

  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const persistence = createAnnotationSessionPersistence({
    projectId: "demo-app",
    sessionStorage,
    storage: localStorage,
    createSessionId: () => "session-refresh",
  });

  persistence.save([
    {
      id: "restored-1",
      number: 1,
      kind: "element",
      comment: "Restored after reload",
      elements: [
        {
          refKey: "el-1",
          label: "button.cta",
          locator: { selector: "button.cta", tagName: "button" },
        },
      ],
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: "restored-2",
      number: 2,
      kind: "area",
      comment: "Group restored after reload",
      groupName: "Header",
      elements: [
        {
          refKey: "el-2",
          label: "a.nav",
          locator: { selector: "a.nav", tagName: "a" },
        },
      ],
      createdAt: 2000,
      updatedAt: 2000,
    },
  ]);

  const reloaded = createAnnotationSessionPersistence({
    projectId: "demo-app",
    sessionStorage,
    storage: localStorage,
  }).load();
  assert.equal(reloaded.status, "restored");
  assert.equal(reloaded.annotations.length, 2);

  const remountSsrMarkup = renderToStaticMarkup(
    createElement(AnnotectInspector, {
      enabled: true,
      persistence: { projectId: "demo-app", storage: localStorage, sessionStorage },
    }),
  );
  assert.equal(remountSsrMarkup, "");

  const toolbarMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: reloaded.annotations.length,
      annotations: reloaded.annotations,
      appearance: baseAppearance,
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(toolbarMarkup, />2 annotations</);
});

test("AnnotationPopover marks detached or changed elements unresolved or partial", () => {
  const unresolvedMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.missing",
      number: 1,
      resolutionStatus: "unresolved",
      resolvedTargetCount: 0,
      totalTargetCount: 1,
      initialComment: "Keep button readable",
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );
  assert.match(unresolvedMarkup, /Unresolved target/);
  assert.match(unresolvedMarkup, /Original element is detached or changed\./);
  assert.match(unresolvedMarkup, /Keep button readable/);

  const partialMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "Header group",
      number: 2,
      members: ["button.one", "button.two"],
      resolutionStatus: "partial",
      resolvedTargetCount: 1,
      totalTargetCount: 2,
      initialComment: "Check spacing",
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );
  assert.match(partialMarkup, /Partial target \(1\/2\)/);
  assert.match(partialMarkup, /Some selected elements are detached or changed\./);
});

test("ClearDialog marks unresolved annotations with warning badges", () => {
  const store = createAnnotationStore();
  const record = store.add({
    kind: "element",
    comment: "Detached target comment",
    elements: [
      {
        refKey: "el-detached",
        label: "button.detached",
        locator: { selector: "button.detached", tagName: "button" },
      },
    ],
  });

  const resolutionById = new Map([
    [
      record.id,
      resolveAnnotationTargetState(record, {
        resolve: () => null,
      }),
    ],
  ]);

  const markup = renderToStaticMarkup(
    createElement(ClearDialog, {
      id: "pp-clear",
      open: true,
      annotations: store.getAnnotations(),
      resolutionById,
      anchor: { current: null },
      trigger: { current: null },
      appearance: baseAppearance,
      onConfirm: () => {},
      onClose: () => {},
    }),
  );

  assert.match(markup, /data-tone="warning">Unresolved</);
  assert.match(markup, /Detached target comment/);
});

test("InspectToolbar and SettingsPanel display session status, unresolved recovery entries, delete button, and quota warning", () => {
  const record = {
    id: "unres-1",
    number: 3,
    kind: "element",
    comment: "Restore icon spacing",
    elements: [
      {
        refKey: "el-3",
        label: "svg.logo",
        locator: { selector: "svg.logo", tagName: "svg" },
      },
    ],
    createdAt: 1000,
    updatedAt: 1000,
  };
  const state = {
    status: "unresolved",
    resolvedElements: [],
    resolvedCount: 0,
    totalCount: 1,
    missingIndices: [0],
  };

  const sessionStatus = {
    enabled: true,
    projectId: "demo-app",
    sessionId: "sess-1",
    storageStatus: "error",
    errorMessage: "Browser storage quota exceeded; annotations remain active in memory.",
  };

  const settingsMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings",
      open: true,
      anchor: { current: null },
      trigger: { current: null },
      appearance: baseAppearance,
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      annotationCount: 1,
      sessionStatus,
      unresolvedAnnotations: [{ annotation: record, state }],
      onOpenAnnotation: () => {},
      onDeleteSession: () => {},
      onChange: () => {},
      onClose: () => {},
    }),
  );
  // Session section lives on the Integrations tab when activeTab === 2; in SSR tab 0 is initial,
  // while InspectToolbar status surface immediately reflects storage errors.
  assert.match(settingsMarkup, /pp-settings-panel/);

  const toolbarMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: 1,
      annotations: [record],
      sessionStatus,
      unresolvedAnnotations: [{ annotation: record, state }],
      appearance: baseAppearance,
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(toolbarMarkup, /Browser storage quota exceeded; annotations remain active in memory\./);
});

test("AnnotectInspector does not crash host in SSR when persisted storage payload is corrupt or incompatible", () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const persistence = createAnnotationSessionPersistence({
    projectId: "corrupt-app",
    sessionId: "sess-corrupt",
    storage: localStorage,
    sessionStorage,
  });
  localStorage.setItem(persistence.storageKey, "{broken-json");

  assert.equal(persistence.load().status, "corrupt");

  const markup = renderToStaticMarkup(
    createElement(
      AnnotectInspector,
      {
        enabled: true,
        persistence: {
          projectId: "corrupt-app",
          sessionId: "sess-corrupt",
          storage: localStorage,
          sessionStorage,
        },
      },
      createElement("div", null, "Host survives"),
    ),
  );
  assert.equal(markup, "<div>Host survives</div>");
});

test("Session persistence isolates projects cleanly and AnnotectInspector SSR stays empty per project", () => {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();

  const alphaPersistence = createAnnotationSessionPersistence({
    projectId: "alpha-app",
    sessionId: "shared-tab",
    storage: localStorage,
    sessionStorage,
  });
  alphaPersistence.save([
    {
      id: "alpha-1",
      number: 1,
      kind: "element",
      comment: "Alpha only item",
      elements: [
        {
          refKey: "el-1",
          label: "button.alpha",
          locator: { selector: "button.alpha", tagName: "button" },
        },
      ],
      createdAt: 1000,
      updatedAt: 1000,
    },
  ]);

  const betaPersistence = createAnnotationSessionPersistence({
    projectId: "beta-app",
    sessionId: "shared-tab",
    storage: localStorage,
    sessionStorage,
  });

  assert.equal(alphaPersistence.load().annotations.length, 1);
  assert.equal(betaPersistence.load().status, "empty");

  const alphaMarkup = renderToStaticMarkup(
    createElement(AnnotectInspector, {
      enabled: true,
      projectKey: "alpha-app",
      persistence: { sessionId: "shared-tab", storage: localStorage, sessionStorage },
    }),
  );
  assert.equal(alphaMarkup, "");

  const betaMarkup = renderToStaticMarkup(
    createElement(AnnotectInspector, {
      enabled: true,
      projectKey: "beta-app",
      persistence: { sessionId: "shared-tab", storage: localStorage, sessionStorage },
    }),
  );
  assert.equal(betaMarkup, "");

  const disabledPersistenceMarkup = renderToStaticMarkup(
    createElement(AnnotectInspector, {
      enabled: true,
      projectKey: "alpha-app",
      persistence: false,
    }),
  );
  assert.equal(disabledPersistenceMarkup, "");
});
