// Scoped to Preferences so the annotation and clear dialogs keep their own layout.
export const preferencesPanelStyles: string = `
[data-pageprobe-ui].pp-settings-panel.pp-preferences-panel {
  --pp-control-size: var(--pp-control-size-lg);
  --pp-preferences-surface: var(--pp-toolbar-surface);
  --pp-preferences-card: var(--pp-surface);
  --pp-preferences-accent: var(--pp-success);
  --pp-preferences-lime-foreground: var(--pp-text);

  width: min(var(--pp-panel-width), var(--pp-settings-width, calc(100vw - 16px)));
  font-size: var(--pp-text-xs);
}

[data-pageprobe-ui].pp-settings-panel.pp-preferences-panel[data-open="true"] {
  opacity: 1;
  visibility: visible;
  translate: none;
  transition: none;
}

[data-pageprobe-ui].pp-preferences-panel[data-theme="dark"] {
  --pp-preferences-card: color-mix(in srgb, var(--pp-surface), var(--pp-accent) 5%);
  --pp-preferences-accent: var(--pp-toolbar-lime);
  --pp-preferences-lime-foreground: var(--pp-accent-foreground);
}

.pp-preferences-panel::after { content: none; }

.pp-preferences-panel .pp-settings-surface {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  background: var(--pp-preferences-surface);
  box-shadow: none;
}

.pp-preferences-panel .pp-settings-header {
  flex: none;
  gap: var(--pp-space-2);
  padding: var(--pp-space-2);
}

.pp-settings-logo {
  display: grid;
  flex: 0 0 var(--pp-control-size);
  height: var(--pp-control-size);
  place-items: center;
  border-radius: var(--pp-radius-md);
  background: var(--pp-toolbar-lime);
  color: var(--pp-preferences-lime-foreground);
}

.pp-settings-brand { flex: 1; min-width: 0; }

.pp-preferences-panel .pp-settings-header h2 {
  font-size: var(--pp-text-xl);
  line-height: 1.25;
}

.pp-preferences-panel .pp-version {
  display: block;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: var(--pp-text-xs);
}

.pp-preferences-panel :is(.pp-settings-logo, .pp-setting-group h3) svg {
  flex: none;
  width: var(--pp-icon-size-lg);
  height: var(--pp-icon-size-lg);
}

.pp-preferences-panel :is(.pp-settings-close, .pp-settings-reset) svg {
  flex: none;
  width: var(--pp-icon-size);
  height: var(--pp-icon-size);
}

.pp-preferences-panel .pp-settings-tabs {
  flex: none;
  margin: 0 var(--pp-space-2);
  padding: 3px;
  border: 0;
  border-radius: var(--pp-radius-lg);
  background: var(--pp-preferences-card);
}

.pp-settings-tab-selection {
  position: absolute;
  inset: 3px auto 3px 3px;
  z-index: -1;
  width: calc((100% - 6px) / 3);
  border-radius: var(--pp-radius-md);
  background: var(--pp-surface-active);
  pointer-events: none;
}

.pp-preferences-panel .pp-settings-tabs button {
  min-height: var(--pp-control-size);
  border-radius: var(--pp-radius-md);
  font-size: var(--pp-text-lg);
  font-weight: 500;
}

.pp-settings-scroll {
  min-height: 0;
  padding: 0 var(--pp-space-2) var(--pp-space-3);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--pp-border) transparent;
}

.pp-preferences-panel .pp-settings-content {
  border: 0;
}

.pp-preferences-panel .pp-setting-group { padding: var(--pp-space-3) 0 0; }

.pp-preferences-panel .pp-setting-group h3 {
  display: flex;
  align-items: center;
  gap: var(--pp-space-2);
  margin-bottom: var(--pp-space-2);
  color: var(--pp-text);
  font: 600 var(--pp-text-xl)/1.25 var(--pp-font);
}

.pp-preferences-panel .pp-setting-group h3 span { min-width: 0; }

.pp-settings-card {
  display: flow-root;
  padding: 0 var(--pp-space-2);
  border-radius: var(--pp-radius-xl);
  background: var(--pp-preferences-card);
}

.pp-preferences-panel .pp-setting-row {
  gap: var(--pp-space-2);
  min-height: var(--pp-control-size);
  padding: var(--pp-space-1) 0;
  font-size: var(--pp-text-lg);
}

.pp-preferences-panel .pp-setting-switch {
  min-height: calc(var(--pp-control-size) + var(--pp-space-1));
}

.pp-preferences-panel .pp-setting-copy {
  gap: 2px;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  font-size: var(--pp-text-lg);
  font-weight: 500;
}

.pp-preferences-panel .pp-setting-copy small { font-size: var(--pp-text-xs); }

.pp-preferences-panel :is(.pp-theme-select, .pp-setting-select) {
  flex: 0 1 52%;
  height: var(--pp-control-size);
  min-height: var(--pp-control-size);
  min-width: 0;
  max-width: 100%;
  padding-inline: var(--pp-space-2) var(--pp-space-1);
  border-color: var(--pp-border);
  border-radius: var(--pp-radius-full);
  background: var(--pp-preferences-card);
  color: var(--pp-text);
  font-size: var(--pp-text-lg);
  font-weight: 400;
  line-height: 1.4;
  padding-block: calc((var(--pp-control-size) - 1lh - 2px) / 2);
}

.pp-preferences-panel .pp-switch-track {
  flex: 0 0 var(--pp-control-size);
  height: calc(var(--pp-icon-size) + var(--pp-space-1));
  padding: 1px;
  box-shadow: none;
}

.pp-preferences-panel .pp-switch-track::after {
  width: var(--pp-icon-size);
  height: var(--pp-icon-size);
  background: var(--pp-text-secondary);
  box-shadow: none;
}

.pp-preferences-panel .pp-setting-switch[aria-checked="true"] .pp-switch-track {
  border-color: var(--pp-toolbar-lime);
  background: var(--pp-toolbar-lime);
}

.pp-preferences-panel .pp-setting-switch[aria-checked="true"] .pp-switch-track::after {
  background: var(--pp-preferences-lime-foreground);
  transform: translateX(calc(var(--pp-control-size) - var(--pp-icon-size) - var(--pp-space-1)));
}

.pp-preferences-panel .pp-shortcut-list {
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  padding: 0 0 var(--pp-space-1);
  border: 0;
  font-size: var(--pp-text-lg);
}

.pp-preferences-panel .pp-shortcut-item {
  min-height: calc(var(--pp-control-size) - var(--pp-space-2));
  color: var(--pp-text);
}

.pp-preferences-panel .pp-shortcut-item dt { min-width: 0; }
.pp-preferences-panel .pp-shortcut-item dd { flex: none; }

.pp-preferences-panel :is(.pp-shortcut-key, .pp-shortcut-select) {
  display: inline-block;
  flex-basis: auto;
  padding: 2px 5px;
  border: 0;
  border-radius: var(--pp-radius-sm);
  background: var(--pp-surface-active);
  color: var(--pp-text-secondary);
  font: 500 var(--pp-text-xs)/1.3 var(--pp-font);
}

.pp-preferences-panel .pp-shortcut-select {
  max-width: 54%;
  padding-inline-end: var(--pp-space-1);
  padding-block: calc((var(--pp-control-size) - 1lh) / 2);
}

.pp-preferences-panel .pp-setting-status {
  max-width: 56%;
  padding-inline: var(--pp-space-2);
  font-size: var(--pp-text-xs);
  text-align: center;
}

.pp-preferences-panel .pp-settings-scope-badge {
  flex: none;
  max-width: 44%;
  font-size: var(--pp-text-xs);
}

.pp-preferences-panel .pp-setting-swatches {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  position: relative;
  min-height: var(--pp-control-size);
  padding: var(--pp-space-1) 0;
}

.pp-preferences-panel .pp-setting-swatches legend {
  float: none;
  position: absolute;
  inset-inline-start: 0;
  top: 50%;
  translate: 0 -50%;
  padding: 0;
  font-size: var(--pp-text-lg);
  font-weight: 500;
}

.pp-preferences-panel .pp-setting-swatches > div {
  flex-wrap: nowrap;
  gap: 0;
  margin-inline-start: auto;
  max-width: 65%;
}

.pp-preferences-panel .pp-setting-swatch {
  width: min(var(--pp-control-size), 100%);
  min-width: 0;
  height: var(--pp-control-size);
}

.pp-preferences-panel .pp-setting-swatch > span {
  width: var(--pp-icon-size-lg);
  height: var(--pp-icon-size-lg);
}

.pp-preferences-panel .pp-setting-actions { gap: var(--pp-space-1); }

.pp-preferences-panel .pp-settings-card > .pp-setting-stack:first-child {
  border-top: 0;
  padding-top: var(--pp-space-1);
}

.pp-preferences-panel .pp-setting-stack > .pp-setting-actions:first-child {
  justify-content: flex-start;
  padding-top: 0;
}

.pp-preferences-panel .pp-settings-card > .pp-setting-actions { padding-bottom: var(--pp-space-2); }

.pp-preferences-panel :is(.pp-setting-action-btn, .pp-corner-btn) {
  display: inline-block;
  height: var(--pp-control-size);
  min-height: var(--pp-control-size);
  max-width: 100%;
  padding-inline: var(--pp-space-2);
  border-radius: var(--pp-radius-md);
  font-size: var(--pp-text-xs);
  font-weight: 500;
  text-align: center;
}

.pp-preferences-panel .pp-settings-footer {
  flex: none;
  margin-inline: var(--pp-space-2);
  padding: var(--pp-space-1) 0;
  background: transparent;
}

.pp-preferences-panel .pp-settings-reset {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: var(--pp-space-1);
  min-height: var(--pp-control-size);
  border-radius: var(--pp-radius-sm);
  color: var(--pp-text-secondary);
  font-size: var(--pp-text-xs);
}

.pp-preferences-panel .pp-settings-reset:hover { color: var(--pp-text); }

.pp-preferences-panel .pp-settings-footer-note {
  color: var(--pp-preferences-accent);
  font-size: var(--pp-text-xs);
  text-align: end;
}

.pp-preferences-panel .pp-settings-footer-note[data-tone] {
  overflow: visible;
  white-space: normal;
  overflow-wrap: anywhere;
}

.pp-preferences-panel .pp-settings-footer-note[data-tone="error"] { color: var(--pp-danger); }

.pp-preferences-panel :is(button, select, textarea):focus-visible,
.pp-preferences-panel .pp-settings-content:focus-visible {
  outline-color: var(--pp-preferences-accent);
}

.pp-preferences-panel :is(.pp-version, .pp-setting-copy > span,
  .pp-setting-group h3 span, .pp-setting-status, .pp-shortcut-item dt, .pp-settings-tabs button,
  .pp-setting-select, .pp-theme-select, .pp-setting-action-btn, .pp-corner-btn,
  .pp-setting-row > span:first-child:not(.pp-setting-copy)) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-preferences-panel .pp-setting-copy > small {
  min-width: 0;
  white-space: normal;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
`;
