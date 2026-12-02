import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import { ExportFallbackDialog } from "../dist/ExportFallbackDialog.js";
import { InspectToolbar } from "../dist/InspectToolbar.js";
import { SettingsPanel } from "../dist/SettingsPanel.js";

const baseAppearance = { "data-theme": "dark", "data-accent": "azure" };
const basePreferences = {
  theme: "dark",
  accent: "Azure",
  showOutline: true,
  showTooltip: true,
  exportFormat: "markdown",
  exportTemplate: "",
};

test("InspectToolbar reflects Copy Prompt availability and async clipboard completion states", () => {
  const baseProps = {
    isInspecting: false,
    appearance: baseAppearance,
    preferences: basePreferences,
    integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
    onPreferencesChange: () => {},
    onInspectChange: () => {},
    onNavigate: () => {},
    onSelectTarget: () => {},
    onCopyAll: () => {},
  };

  const emptyMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, { ...baseProps, annotationCount: 0, copyState: "idle" }),
  );
  assert.match(emptyMarkup, /aria-label="Copy Prompt"[^>]*disabled=""/);

  const copyingMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, { ...baseProps, annotationCount: 2, copyState: "copying" }),
  );
  assert.match(copyingMarkup, /aria-label="Copying feedback…"[^>]*disabled=""/);
  assert.match(copyingMarkup, /Copying feedback to clipboard/);
  assert.doesNotMatch(copyingMarkup, /Copied 2 annotations to clipboard/);

  const copiedMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, { ...baseProps, annotationCount: 2, copyState: "copied" }),
  );
  assert.match(copiedMarkup, /aria-label="Copied feedback"[^>]*data-active="true"/);
  assert.match(copiedMarkup, /Copied 2 annotations to clipboard/);

  const fallbackMarkup = renderToStaticMarkup(
    createElement(InspectToolbar, { ...baseProps, annotationCount: 2, copyState: "fallback" }),
  );
  assert.match(fallbackMarkup, /Manual copy dialog opened/);
});

test("SettingsPanel renders Markdown/JSON export options, custom template editor, and action buttons", () => {
  const markdownMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings",
      open: true,
      initialTab: 2,
      anchor: { current: null },
      trigger: { current: null },
      appearance: baseAppearance,
      preferences: { ...basePreferences, exportFormat: "markdown", exportTemplate: "Custom {{annotations}}" },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      annotationCount: 3,
      copyState: "idle",
      onCopyAll: () => {},
      onDownloadAll: () => {},
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.match(markdownMarkup, /id="pp-settings-export-format"/);
  assert.match(markdownMarkup, /<option value="markdown" selected="">Markdown<\/option>/);
  assert.match(markdownMarkup, /id="pp-settings-export-template"/);
  assert.match(markdownMarkup, />Reset template</);
  assert.match(markdownMarkup, />Copy all</);
  assert.match(markdownMarkup, />Download</);

  const jsonMarkup = renderToStaticMarkup(
    createElement(SettingsPanel, {
      id: "pp-settings",
      open: true,
      initialTab: 2,
      anchor: { current: null },
      trigger: { current: null },
      appearance: baseAppearance,
      preferences: { ...basePreferences, exportFormat: "json" },
      integrations: { bridgeConfigured: false, consoleErrors: false, fetchFailures: false },
      annotationCount: 0,
      onCopyAll: () => {},
      onDownloadAll: () => {},
      onChange: () => {},
      onClose: () => {},
    }),
  );
  assert.doesNotMatch(jsonMarkup, /id="pp-settings-export-template"/);
  assert.match(jsonMarkup, /disabled=""[^>]*>Copy all</);
  assert.match(jsonMarkup, /disabled=""[^>]*>Download</);
});

test("AnnotationPopover renders individual Copy button only for saved annotations", () => {
  const newDraftMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      initialComment: "",
      onSave: () => {},
      onCancel: () => {},
    }),
  );
  assert.doesNotMatch(newDraftMarkup, /aria-label="Copy annotation feedback"/);

  const savedCopyingMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      number: 1,
      initialComment: "Adjust padding",
      copyStatus: "copying",
      onCopy: () => {},
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );
  assert.match(savedCopyingMarkup, /disabled="" aria-label="Copy annotation feedback">Copying…<\/button>/);

  const savedCopiedMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.cta",
      number: 1,
      initialComment: "Adjust padding",
      copyStatus: "copied",
      onCopy: () => {},
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );
  assert.match(savedCopiedMarkup, /aria-label="Copy annotation feedback">Copied<\/button>/);
});

test("ExportFallbackDialog is SSR-safe when document is unavailable", () => {
  const markup = renderToStaticMarkup(
    createElement(ExportFallbackDialog, {
      appearance: baseAppearance,
      exportData: {
        content: "# Annotect UI Feedback Export",
        format: "markdown",
        reason: "Clipboard API unavailable",
        scope: "all",
      },
      onDownload: () => {},
      onClose: () => {},
    }),
  );
  assert.equal(markup, "");
});
