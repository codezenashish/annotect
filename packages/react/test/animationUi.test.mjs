import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InspectToolbar } from "../dist/InspectToolbar.js";
import { SettingsPanel } from "../dist/SettingsPanel.js";

const basePreferences = {
  theme: "dark",
  accent: "Azure",
  showOutline: true,
  showTooltip: true,
  animationScope: "page",
  pauseVideos: true,
};

test("InspectToolbar renders scope-aware animation pause/resume labels and pressed state", () => {
  const pagePausedMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: false,
      annotationCount: 0,
      areAnimationsPaused: true,
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: basePreferences,
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(pagePausedMarkup, /aria-label="Resume website animations"[^>]*aria-pressed="true"/);

  const selectionPausedMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, {
      isInspecting: true,
      annotationCount: 0,
      areAnimationsPaused: false,
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: { ...basePreferences, animationScope: "selection", pauseVideos: false },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onPreferencesChange: () => {},
      onInspectChange: () => {},
      onNavigate: () => {},
      onSelectTarget: () => {},
    }),
  );
  assert.match(selectionPausedMarkup, /aria-label="Pause selected element animations"/);
});

test("SettingsPanel renders animation scope and video pause controls", () => {
  const markup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings",
      open: true,
      anchor: { current: null },
      trigger: { current: null },
      appearance: { "data-theme": "dark", "data-accent": "azure" },
      preferences: { ...basePreferences, animationScope: "selection", pauseVideos: false },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.match(markup, /aria-label="Animations"/);
  assert.match(markup, /Pause scope/);
  assert.match(markup, /value="selection" selected=""/);
  assert.match(markup, /aria-checked="false"[^>]*aria-label="Pause playing videos"/);
});
