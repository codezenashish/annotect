import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createAnnotationStore, exportFeedback } from "@annotect/core";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import { InspectToolbar } from "../dist/InspectToolbar.js";
import { toolbarStyles } from "../dist/inspectToolbarStyles.js";
import { AnnotectInspector } from "../dist/AnnotectInspector.js";
import { overlayHostStyles } from "../dist/outlineStyles.js";
import {
  DEFAULT_PROBE_PREFERENCES,
  SETTINGS_STORAGE_SCHEMA,
  SETTINGS_STORAGE_SCHEMA_VERSION,
  clearStoredPreferences,
  exportSettingsJson,
  getSettingsStorageKey,
  importSettingsJson,
  matchesInspectShortcut,
  readStoredPreferences,
  saveStoredPreferences,
} from "../dist/probePreferences.js";
import { SettingsPanel } from "../dist/SettingsPanel.js";
import { settingsStyles } from "../dist/settingsStyles.js";
import {
  clearToolbarPosition,
  detectToolbarCorner,
  getToolbarPositionStorageKey,
  readToolbarPosition,
  resolveToolbarCornerPosition,
  saveToolbarPosition,
} from "../dist/toolbarPosition.js";

function installMemoryWindow(context, origin = "http://localhost:5173") {
  const store = new Map();
  globalThis.window = {
    location: { origin, pathname: "/demo" },
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  };
  context.after(() => {
    delete globalThis.window;
  });
  return store;
}

test("persists validated preferences per project across simulated reloads and resets safely", (context) => {
  // SSR defaults without window
  assert.deepEqual(readStoredPreferences("project-alpha"), DEFAULT_PROBE_PREFERENCES);
  assert.equal(saveStoredPreferences({ theme: "dark" }, "project-alpha"), false);
  assert.equal(clearStoredPreferences("project-alpha"), false);

  const storage = installMemoryWindow(context);
  const alphaKey = getSettingsStorageKey("project-alpha");
  const betaKey = getSettingsStorageKey("project-beta");
  assert.notEqual(alphaKey, betaKey);
  assert.match(getSettingsStorageKey(), /^annotect\.settings\.v1\.origin:/);

  const saved = saveStoredPreferences(
    {
      ...DEFAULT_PROBE_PREFERENCES,
      theme: "dark",
      accent: "Mint",
      contextDetail: "detailed",
      inspectShortcut: "Alt+Shift+P",
      exportFormat: "json",
    },
    "project-alpha",
  );
  assert.equal(saved, true);

  // Simulated reload reads saved settings for project-alpha without leaking into project-beta.
  const reloadedAlpha = readStoredPreferences("project-alpha");
  assert.equal(reloadedAlpha.theme, "dark");
  assert.equal(reloadedAlpha.accent, "Mint");
  assert.equal(reloadedAlpha.contextDetail, "detailed");
  assert.equal(reloadedAlpha.inspectShortcut, "Alt+Shift+P");
  assert.equal(reloadedAlpha.exportFormat, "json");

  assert.deepEqual(readStoredPreferences("project-beta"), DEFAULT_PROBE_PREFERENCES);

  // Resetting clears only the target project's preferences.
  assert.equal(clearStoredPreferences("project-alpha"), true);
  assert.deepEqual(readStoredPreferences("project-alpha"), DEFAULT_PROBE_PREFERENCES);
  assert.equal(storage.has(alphaKey), false);
});

test("corrupt, wrong-schema, oversized, or denied storage falls back cleanly to defaults", (context) => {
  const storage = installMemoryWindow(context);
  const key = getSettingsStorageKey("app");

  storage.set(key, "{invalid-json");
  assert.deepEqual(readStoredPreferences("app"), DEFAULT_PROBE_PREFERENCES);

  storage.set(
    key,
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 99,
      preferences: { ...DEFAULT_PROBE_PREFERENCES, theme: "light" },
    }),
  );
  assert.deepEqual(readStoredPreferences("app"), DEFAULT_PROBE_PREFERENCES);

  storage.set(
    key,
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: SETTINGS_STORAGE_SCHEMA_VERSION,
      preferences: { theme: "neon", accent: "Azure", showOutline: true, showTooltip: true },
    }),
  );
  assert.deepEqual(readStoredPreferences("app"), DEFAULT_PROBE_PREFERENCES);

  storage.set(key, `{"__proto__":{"polluted":true}}`);
  assert.deepEqual(readStoredPreferences("app"), DEFAULT_PROBE_PREFERENCES);

  Object.defineProperty(globalThis.window, "localStorage", {
    get() {
      throw new Error("Storage blocked");
    },
  });
  assert.deepEqual(readStoredPreferences("app"), DEFAULT_PROBE_PREFERENCES);
  assert.equal(saveStoredPreferences(DEFAULT_PROBE_PREFERENCES, "app"), false);
  assert.equal(clearStoredPreferences("app"), false);
});

test("safe JSON export/import round-trips valid payloads and rejects malicious or invalid inputs", () => {
  const json = exportSettingsJson(
    {
      ...DEFAULT_PROBE_PREFERENCES,
      theme: "light",
      accent: "Violet",
      contextDetail: "compact",
      inspectShortcut: "Alt+Shift+V",
      exportTemplate: "Route={{route}}\u0000",
    },
    {
      projectKey: "demo-site",
      toolbarPosition: { right: 24, bottom: 32 },
      now: () => Date.UTC(2026, 0, 15, 12, 0, 0),
    },
  );

  const imported = importSettingsJson(json);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.preferences.theme, "light");
    assert.equal(imported.preferences.accent, "Violet");
    assert.equal(imported.preferences.contextDetail, "compact");
    assert.equal(imported.preferences.inspectShortcut, "Alt+Shift+V");
    assert.equal(imported.preferences.exportTemplate, "Route={{route}}");
    assert.deepEqual(imported.toolbarPosition, { right: 24, bottom: 32 });
  }

  const invalidCases = [
    "",
    "   ",
    "{not json",
    "[]",
    JSON.stringify({
      schema: "other.schema",
      version: 1,
      preferences: DEFAULT_PROBE_PREFERENCES,
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 2,
      preferences: DEFAULT_PROBE_PREFERENCES,
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 1,
      preferences: { theme: "dark" },
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 1,
      preferences: { ...DEFAULT_PROBE_PREFERENCES, theme: "sepia" },
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 1,
      preferences: { ...DEFAULT_PROBE_PREFERENCES, showOutline: "yes" },
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 1,
      preferences: { ...DEFAULT_PROBE_PREFERENCES, unknownFlag: true },
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 1,
      preferences: DEFAULT_PROBE_PREFERENCES,
      toolbarPosition: { right: -10, bottom: 16 },
    }),
    JSON.stringify({
      schema: SETTINGS_STORAGE_SCHEMA,
      version: 1,
      preferences: DEFAULT_PROBE_PREFERENCES,
      toolbarPosition: { right: 16, bottom: 16, left: 0 },
    }),
    `{"schema":"annotect.settings","version":1,"__proto__":{"evil":true},"preferences":${JSON.stringify(DEFAULT_PROBE_PREFERENCES)}}`,
    `{"schema":"annotect.settings","version":1,"preferences":{"theme":"dark","accent":"Azure","showOutline":true,"showTooltip":true,"constructor":{}}}`,
    `{"schema":"annotect.settings","version":1,"preferences":${JSON.stringify({
      ...DEFAULT_PROBE_PREFERENCES,
      exportTemplate: "x".repeat(40_000),
    })}}`,
  ];

  for (const payload of invalidCases) {
    const result = importSettingsJson(payload);
    assert.equal(result.ok, false, `Expected invalid payload rejection for: ${payload.slice(0, 80)}`);
  }
});

test("computes and persists per-project toolbar corner presets cleanly", (context) => {
  const storage = installMemoryWindow(context);
  assert.equal(getToolbarPositionStorageKey(), "annotect.toolbar.position");
  assert.notEqual(getToolbarPositionStorageKey("a"), getToolbarPositionStorageKey("b"));

  const topLeft = resolveToolbarCornerPosition("top-left", 1200, 800, 58, 58);
  const topRight = resolveToolbarCornerPosition("top-right", 1200, 800, 58, 58);
  const bottomLeft = resolveToolbarCornerPosition("bottom-left", 1200, 800, 58, 58);
  const bottomRight = resolveToolbarCornerPosition("bottom-right", 1200, 800, 58, 58);

  assert.equal(detectToolbarCorner(topLeft, 1200, 800, 58, 58), "top-left");
  assert.equal(detectToolbarCorner(topRight, 1200, 800, 58, 58), "top-right");
  assert.equal(detectToolbarCorner(bottomLeft, 1200, 800, 58, 58), "bottom-left");
  assert.equal(detectToolbarCorner(bottomRight, 1200, 800, 58, 58), "bottom-right");
  assert.equal(detectToolbarCorner({ right: 320, bottom: 260 }, 1200, 800, 58, 58), "custom");

  saveToolbarPosition(topLeft, "project-one");
  assert.deepEqual(readToolbarPosition("project-one"), topLeft);
  assert.equal(readToolbarPosition("project-two"), undefined);
  assert.equal(storage.has(getToolbarPositionStorageKey("project-one")), true);

  clearToolbarPosition("project-one");
  assert.equal(readToolbarPosition("project-one"), undefined);
});

test("matches configured inspect shortcuts and suppresses disabled shortcuts", () => {
  const keyI = { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: "KeyI", key: "I" };
  const keyP = { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: "KeyP", key: "P" };
  const keyV = { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, code: "KeyV", key: "V" };

  assert.equal(matchesInspectShortcut(keyI, "Alt+Shift+I"), true);
  assert.equal(matchesInspectShortcut(keyP, "Alt+Shift+I"), false);
  assert.equal(matchesInspectShortcut(keyP, "Alt+Shift+P"), true);
  assert.equal(matchesInspectShortcut(keyV, "Alt+Shift+V"), true);
  assert.equal(matchesInspectShortcut({ ...keyI, ctrlKey: true }, "Alt+Shift+I"), false);
  assert.equal(matchesInspectShortcut(keyI, "off"), false);
});

test("applies contextDetail to AnnotationPopover and exported feedback metadata", () => {
  const store = createAnnotationStore();
  store.add({
    kind: "element",
    comment: "Adjust button contrast",
    elements: [
      {
        refKey: "el-1",
        label: "button.cta",
        locator: { selector: "button.cta", tagName: "button" },
        snapshot: {
          htmlTagName: "button",
          textContent: "Continue",
          computedStyles: { color: "rgb(255, 255, 255)", display: "inline-flex" },
          boundingRect: { x: 10, y: 20, width: 120, height: 40 },
        },
      },
    ],
  });

  const compactExport = exportFeedback(store.getAnnotations(), {
    format: "json",
    contextDetail: "compact",
  });
  const compactRef = compactExport.document.annotations[0].elements[0];
  assert.equal(compactRef.computedStyles, undefined);
  assert.equal(compactRef.textPreview, undefined);

  const detailedExport = exportFeedback(store.getAnnotations(), {
    format: "json",
    contextDetail: "detailed",
  });
  const detailedRef = detailedExport.document.annotations[0].elements[0];
  assert.deepEqual(detailedRef.computedStyles, { color: "rgb(255, 255, 255)", display: "inline-flex" });
  assert.equal(detailedRef.textPreview, "Continue");

  const element = {
    htmlTagName: "button",
    cssClassName: "cta",
    computedStyles: { display: "inline-flex", color: "rgb(255, 255, 255)" },
  };
  const compactPopover = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      element,
      contextDetail: "compact",
      initialComment: "Keep crisp",
      onSave: () => {},
      onCancel: () => {},
    }),
  );
  assert.match(compactPopover, /aria-label="Element details" aria-expanded="false"/);
  assert.doesNotMatch(compactPopover, /pp-element-properties/);

  const detailedPopover = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      element,
      contextDetail: "detailed",
      initialComment: "Keep crisp",
      onSave: () => {},
      onCancel: () => {},
    }),
  );
  assert.match(detailedPopover, /aria-label="Element details" aria-expanded="true"/);
  assert.match(detailedPopover, /aria-label="Computed styles"/);
});

test("renders compact SettingsPanel tabs, theme/context/shortcut/corner/JSON/reset controls, and solid tokens without leakage", async () => {
  const generalMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings-general",
      open: true,
      initialTab: 0,
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "light", "data-accent": "mint" },
      preferences: { ...DEFAULT_PROBE_PREFERENCES, theme: "light", accent: "Mint", contextDetail: "detailed" },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      projectKey: "docs-site",
      projectLabel: "docs-site",
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.match(generalMarkup, /Annotect/);
  assert.match(generalMarkup, /Context detail/);
  assert.match(generalMarkup, /aria-label="Shortcuts"/);
  assert.match(generalMarkup, /Alt\+Shift\+I/);
  assert.match(generalMarkup, /Reset defaults/);
  assert.match(generalMarkup, /Saved for docs-site/);

  const appearanceMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings-appearance",
      open: true,
      initialTab: 1,
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "dark", "data-accent": "violet" },
      preferences: { ...DEFAULT_PROBE_PREFERENCES, theme: "dark", accent: "Violet" },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      activeToolbarCorner: "top-left",
      onToolbarCornerChange: () => {},
      onResetToolbarPosition: () => {},
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.match(appearanceMarkup, /Toolbar position/);
  assert.match(appearanceMarkup, /aria-label="Theme"/);
  assert.match(appearanceMarkup, /Top left/);
  assert.match(appearanceMarkup, /Top right/);
  assert.match(appearanceMarkup, /Bottom left/);
  assert.match(appearanceMarkup, /Bottom right/);
  assert.match(appearanceMarkup, /Reset position/);
  assert.match(appearanceMarkup, /data-active="true"/);

  const integrationsMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings-integrations",
      open: true,
      initialTab: 2,
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: DEFAULT_PROBE_PREFERENCES,
      integrations: { bridgeConfigured: true, consoleErrors: true, fetchFailures: false },
      projectKey: "docs-site",
      projectLabel: "docs-site",
      sessionStatus: {
        enabled: true,
        projectId: "docs-site",
        sessionId: "sess-1",
        storageStatus: "ready",
      },
      onDeleteSession: () => {},
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.match(integrationsMarkup, /Settings JSON/);
  assert.match(integrationsMarkup, /Export JSON/);
  assert.match(integrationsMarkup, /Import file/);
  assert.match(integrationsMarkup, /Apply JSON/);
  assert.match(integrationsMarkup, /Saved locally/);
  assert.match(integrationsMarkup, /Delete session/);

  const toolbarMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: 0,
      appearance: { "data-theme": "light", "data-accent": "azure" },
      preferences: { ...DEFAULT_PROBE_PREFERENCES, inspectShortcut: "Alt+Shift+P" },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(toolbarMarkup, /aria-keyshortcuts="Alt\+Shift\+P"/);

  const annotectMarkup = renderToStaticMarkup(
    createElement(AnnotectInspector, { enabled: true, projectKey: "docs-site" }, createElement("main", null, "App")),
  );
  assert.equal(annotectMarkup, "<main>App</main>");

  // Verify solid surfaces (no glassmorphism) and Shadow DOM / host-CSS isolation rules.
  assert.doesNotMatch(settingsStyles, /backdrop-filter/);
  assert.doesNotMatch(toolbarStyles, /backdrop-filter/);
  assert.match(overlayHostStyles, /all:\s*initial;/);
  assert.match(settingsStyles, /all:\s*unset;/);
  assert.match(settingsStyles, /--pp-surface/);
  assert.match(toolbarStyles, /pointer-events:\s*auto;/);
  assert.match(toolbarStyles, /letter-spacing:\s*normal;/);
  assert.match(toolbarStyles, /word-spacing:\s*normal;/);
  assert.match(toolbarStyles, /text-shadow:\s*none;/);

  const inspectToolbarSource = await readFile(new URL("../src/InspectToolbar.tsx", import.meta.url), "utf8");
  assert.match(inspectToolbarSource, /<ShadowOverlay[\s\S]*?<InspectToolbarInner/);
  assert.match(inspectToolbarSource, /<ShadowOverlay[\s\S]*?<SettingsPanel/);
  assert.match(inspectToolbarSource, /<ShadowOverlay[\s\S]*?<ClearDialog/);
  assert.match(inspectToolbarSource, /<ShadowOverlay[\s\S]*?<AnnotationPanel/);
});
