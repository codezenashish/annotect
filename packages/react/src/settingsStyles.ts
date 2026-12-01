export const settingsStyles: string = `
[data-pageprobe-ui].pp-settings-panel {
  --pp-control-size: 32px;
  --pp-radius-sm: 10px;
  position: fixed;
  z-index: 2147483647;
  isolation: isolate;
  box-sizing: border-box;
  width: min(340px, var(--pp-settings-width, calc(100vw - 16px)));
  margin: 0;
  color: var(--pp-text);
  font: 400 14px/1.4 var(--pp-font);
  letter-spacing: normal;
  text-transform: none;
  text-align: start;
  cursor: auto !important;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  translate: 0 6px;
  transition: opacity var(--pp-duration-normal) var(--pp-ease),
    translate var(--pp-duration-normal) var(--pp-ease), visibility var(--pp-duration-normal);
}

.pp-settings-panel :is(div, section, header, footer, h2, h3, p, form, label, fieldset, legend, ul, li, dl, dt, dd, small, span, code, kbd) {
  box-sizing: border-box;
  letter-spacing: normal;
  text-transform: none;
}

.pp-settings-panel :is(h2, h3, p, ul, li, dl, dt, dd, fieldset, legend) {
  margin: 0;
  padding: 0;
  border: 0;
}

[data-pageprobe-ui].pp-settings-panel[data-open="true"] {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  translate: none;
  transition-property: opacity, translate;
}

@starting-style {
  [data-pageprobe-ui].pp-settings-panel[data-open="true"] {
    opacity: 0;
    translate: 0 6px;
  }
}

.pp-settings-panel::after {
  content: "";
  position: absolute;
  left: var(--pp-arrow-x, 50%);
  width: 10px;
  height: 10px;
  background: var(--pp-surface);
  border: solid var(--pp-border);
  border-width: 0 1px 1px 0;
  pointer-events: none;
  transform: translateX(-50%) rotate(45deg);
  bottom: -5px;
}

.pp-settings-panel[data-side="below"]::after {
  top: -5px;
  bottom: auto;
  transform: translateX(-50%) rotate(225deg);
}

.pp-settings-surface {
  box-sizing: border-box;
  max-height: var(--pp-settings-height);
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--pp-surface);
  border: 1px solid var(--pp-border);
  border-radius: 20px;
  box-shadow: var(--pp-shadow-lg);
}

.pp-settings-panel :is(button, select) {
  all: unset;
  box-sizing: border-box;
  font: inherit;
  color: inherit;
  cursor: pointer !important;
}

.pp-settings-panel :is(button, select):focus-visible,
.pp-settings-panel .pp-settings-content:focus-visible,
.pp-settings-panel .pp-setting-swatch input:focus-visible + span {
  outline: 2px solid var(--pp-accent);
  outline-offset: 2px;
}

.pp-settings-panel .pp-settings-content:focus-visible { outline-offset: -3px; }

.pp-settings-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 14px 12px 12px 16px;
}

.pp-settings-header h2 {
  margin: 0;
  font: 600 16px/1.25 var(--pp-font);
}

.pp-version {
  padding: 2px 6px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-full);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.pp-settings-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.pp-settings-panel :is(.pp-theme-select, .pp-setting-select) {
  appearance: auto;
  min-width: 0;
  min-height: var(--pp-control-size);
  padding-inline: 7px 3px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.pp-settings-panel .pp-theme-select {
  margin-inline-start: auto;
}

.pp-settings-panel .pp-settings-close {
  display: grid;
  place-items: center;
  flex: 0 0 var(--pp-control-size);
  height: var(--pp-control-size);
  border-radius: var(--pp-radius-sm);
  color: var(--pp-text-secondary);
}

.pp-settings-close svg { display: block; width: 16px; height: 16px; }

.pp-settings-panel :is(.pp-theme-select, .pp-setting-select, .pp-settings-close):hover {
  background: var(--pp-surface-hover);
  color: var(--pp-text);
}

.pp-settings-tabs {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0 16px 14px;
  padding: 3px;
  border: 1px solid var(--pp-divider);
  border-radius: 12px;
  background: var(--pp-bg);
}

.pp-settings-panel .pp-settings-tabs button {
  min-height: 34px;
  border-radius: 8px;
  color: var(--pp-text-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
  text-align: center;
}

.pp-settings-panel .pp-settings-tabs button:hover,
.pp-settings-panel .pp-settings-tabs button[aria-selected="true"] { color: var(--pp-text); }
.pp-settings-panel .pp-settings-tabs button[aria-selected="true"] { font-weight: 600; }

.pp-settings-content { border-top: 1px solid var(--pp-divider); }
.pp-settings-content[hidden] { display: none; }

.pp-setting-group { padding: 12px 16px 10px; }

.pp-setting-group h3 {
  margin: 0 0 3px;
  color: var(--pp-text-secondary);
  font: 600 12px/1.4 var(--pp-font);
}

.pp-settings-panel .pp-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 10px 0;
  box-sizing: border-box;
  text-align: start;
}

.pp-setting-group .pp-setting-row + .pp-setting-row { border-top: 1px solid var(--pp-divider); }

.pp-setting-copy { display: grid; gap: 3px; font-weight: 600; }
.pp-setting-copy small { color: var(--pp-text-secondary); font: 400 12px/1.4 var(--pp-font); }

.pp-switch-track {
  box-sizing: border-box;
  flex: 0 0 38px;
  height: 22px;
  padding: 2px;
  border: 1px solid var(--pp-border);
  border-radius: var(--pp-radius-full);
  background: var(--pp-surface-active);
  transition: background-color var(--pp-duration-fast);
}

.pp-switch-track::after {
  content: "";
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--pp-surface);
  box-shadow: 0 1px 3px #151c3450;
  transition: transform var(--pp-duration-normal) var(--pp-ease), background-color var(--pp-duration-fast);
}

.pp-setting-switch[aria-checked="true"] .pp-switch-track {
  background: var(--pp-accent-soft);
  border-color: var(--pp-accent);
}

.pp-setting-switch[aria-checked="true"] .pp-switch-track::after {
  background: var(--pp-accent);
  transform: translateX(16px);
}

.pp-settings-panel .pp-setting-switch:hover .pp-setting-copy > span { color: var(--pp-text-secondary); }

.pp-setting-swatches {
  display: flow-root;
  min-width: 0;
  margin: 0;
  padding: 8px 0 0;
  border: 0;
}

.pp-setting-swatches legend { float: left; padding: 8px 0; font-weight: 600; }
.pp-setting-swatches > div { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }

.pp-setting-swatch {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 36px;
  cursor: pointer !important;
}

.pp-setting-swatch input {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  margin: 0;
}

.pp-setting-swatch > span {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--pp-swatch);
  transition: scale var(--pp-duration-fast);
}

.pp-setting-swatch:hover > span { scale: 1.1; }
.pp-setting-swatch input:checked + span {
  box-shadow: 0 0 0 3px var(--pp-surface), 0 0 0 5px var(--pp-swatch);
}
.pp-settings-panel .pp-setting-swatch input:focus-visible + span { outline-offset: 7px; }

.pp-setting-status {
  flex: none;
  padding: 3px 8px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-full);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font-size: 12px;
}

.pp-setting-status[data-active] { font-weight: 600; color: var(--pp-text); }

.pp-setting-stack {
  display: grid;
  gap: 8px;
  padding: 10px 0;
  border-top: 1px solid var(--pp-divider);
}

.pp-setting-textarea, .pp-setting-input {
  box-sizing: border-box;
  width: 100%;
  padding: 8px;
  border: 1px solid var(--pp-border);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  color: var(--pp-text);
  font: 400 12px/1.45 var(--pp-font-mono, monospace);
  cursor: text !important;
}

.pp-setting-textarea { min-height: 76px; resize: vertical; }

.pp-setting-textarea:focus-visible, .pp-setting-input:focus-visible {
  outline: 2px solid var(--pp-accent);
  outline-offset: 2px;
}

.pp-setting-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  padding-top: 6px;
}

.pp-settings-panel .pp-setting-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: var(--pp-control-size);
  padding-inline: 10px;
  border: 1px solid var(--pp-border);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  color: var(--pp-text);
  font-size: 12px;
  font-weight: 600;
}

.pp-settings-panel .pp-setting-action-btn:enabled:hover {
  background: var(--pp-surface-hover);
}

.pp-settings-panel .pp-setting-action-btn[data-active="true"] {
  border-color: var(--pp-accent);
  background: var(--pp-accent-soft);
  color: var(--pp-accent);
}

.pp-settings-panel .pp-setting-action-btn:disabled {
  color: var(--pp-text-secondary);
  opacity: .6;
  cursor: default !important;
}

.pp-clear-body {
  padding: 0 16px 14px;
  display: grid;
  gap: 10px;
}

.pp-clear-description {
  margin: 0;
  color: var(--pp-text-secondary);
  font-size: 13px;
}

.pp-clear-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--pp-text-secondary);
}

.pp-settings-panel .pp-clear-toggle-all {
  padding: 4px 8px;
  border: 1px solid var(--pp-divider);
  border-radius: 8px;
  background: var(--pp-bg);
  color: var(--pp-text);
  font-size: 12px;
  font-weight: 600;
}

.pp-settings-panel .pp-clear-toggle-all:hover {
  background: var(--pp-surface-hover);
}

.pp-clear-list {
  display: grid;
  gap: 6px;
  max-height: 180px;
  overflow: auto;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pp-clear-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  cursor: pointer;
}

.pp-clear-item:hover {
  background: var(--pp-surface-hover);
}

.pp-clear-item input[type="checkbox"] {
  margin: 3px 0 0;
  accent-color: var(--pp-accent);
  cursor: pointer;
}

.pp-clear-item-copy {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 2px;
}

.pp-clear-item-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--pp-text);
}

.pp-clear-item-number {
  color: var(--pp-accent);
  font-variant-numeric: tabular-nums;
}

.pp-clear-item-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-clear-item-badge {
  flex: none;
  margin-inline-start: auto;
  padding: 1px 6px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-full);
  background: var(--pp-surface);
  color: var(--pp-text-secondary);
  font-size: 11px;
  font-weight: 500;
}

.pp-clear-item-badge[data-tone="warning"] {
  border-color: var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
}

.pp-setting-status[data-tone="warning"] {
  border-color: var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
  font-weight: 600;
}

.pp-session-error {
  margin: 6px 0 0;
  padding: 8px 10px;
  border: 1px solid var(--pp-danger);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
  font-size: 12px;
}

.pp-session-unresolved-list {
  display: grid;
  gap: 6px;
  max-height: 150px;
  overflow: auto;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.pp-session-unresolved-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px dashed var(--pp-danger);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
}

.pp-session-unresolved-copy {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 2px;
  font-size: 12px;
}

.pp-session-unresolved-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.pp-session-unresolved-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-session-unresolved-comment {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--pp-text-secondary);
}

.pp-settings-panel .pp-setting-action-btn[data-destructive="true"] {
  border-color: var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
}

.pp-clear-item-comment {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--pp-text-secondary);
}

.pp-clear-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}

.pp-settings-panel .pp-clear-cancel,
.pp-settings-panel .pp-clear-confirm {
  min-height: var(--pp-control-size);
  padding: 0 12px;
  border-radius: var(--pp-radius-sm);
  font-size: 13px;
  font-weight: 600;
}

.pp-settings-panel .pp-clear-cancel {
  border: 1px solid var(--pp-border);
  background: var(--pp-bg);
  color: var(--pp-text);
}

.pp-settings-panel .pp-clear-cancel:hover {
  background: var(--pp-surface-hover);
}

.pp-settings-panel .pp-clear-confirm {
  border: 1px solid var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
}

.pp-settings-panel .pp-clear-confirm:hover:enabled {
  filter: brightness(0.96);
}

.pp-settings-panel .pp-clear-confirm:disabled {
  opacity: 0.5;
  cursor: default !important;
}

[data-pageprobe-ui].pp-panel-dialog {
  width: min(390px, var(--pp-settings-width, calc(100vw - 16px)));
}

.pp-panel-body {
  padding: 0 16px 14px;
  display: grid;
  gap: 10px;
}

.pp-panel-summary {
  margin: 0;
  font-size: 12px;
  color: var(--pp-text-secondary);
}

.pp-panel-bulk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pp-panel-bulk-count {
  font-size: 12px;
  color: var(--pp-text-secondary);
  margin-inline-end: auto;
}

.pp-settings-panel .pp-panel-btn,
.pp-settings-panel .pp-panel-bulk-delete {
  min-height: 28px;
  padding: 0 9px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
}

.pp-settings-panel .pp-panel-btn {
  border: 1px solid var(--pp-divider);
  background: var(--pp-bg);
  color: var(--pp-text);
}

.pp-settings-panel .pp-panel-btn:hover:enabled {
  background: var(--pp-surface-hover);
}

.pp-settings-panel .pp-panel-btn:disabled,
.pp-settings-panel .pp-panel-bulk-delete:disabled {
  opacity: 0.5;
  cursor: default !important;
}

.pp-settings-panel .pp-panel-bulk-delete {
  border: 1px solid var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
}

.pp-panel-list {
  display: grid;
  gap: 8px;
  max-height: 280px;
  overflow: auto;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pp-panel-item {
  display: grid;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
}

.pp-panel-item[data-selected="true"] {
  border-color: var(--pp-accent);
}

.pp-panel-item[data-status="unresolved"] {
  border-style: dashed;
}

.pp-panel-item-top {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.pp-panel-item-top input[type="checkbox"] {
  margin: 3px 0 0;
  accent-color: var(--pp-accent);
  cursor: pointer;
}

.pp-panel-item-meta {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 4px;
}

.pp-panel-item-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
}

.pp-panel-item-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-panel-badge {
  padding: 1px 6px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-full);
  background: var(--pp-surface);
  color: var(--pp-text-secondary);
  font-size: 11px;
  font-weight: 500;
}

.pp-panel-badge[data-tone="warning"] {
  border-color: var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
}

.pp-panel-badge[data-tone="accent"] {
  border-color: var(--pp-accent);
  background: var(--pp-accent-soft);
  color: var(--pp-accent);
}

.pp-panel-item-comment {
  margin: 0;
  font-size: 13px;
  color: var(--pp-text);
  overflow-wrap: anywhere;
}

.pp-panel-members-toggle {
  justify-self: start;
  padding: 2px 6px;
  border: 1px solid var(--pp-divider);
  border-radius: 6px;
  background: var(--pp-surface);
  color: var(--pp-text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.pp-panel-members {
  margin: 0;
  padding: 6px 8px;
  list-style: none;
  display: grid;
  gap: 4px;
  border: 1px solid var(--pp-divider);
  border-radius: 8px;
  background: var(--pp-surface);
  font-size: 11px;
}

.pp-panel-members li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--pp-text-secondary);
}

.pp-panel-members li > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-panel-item-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.pp-settings-panel .pp-panel-item-delete {
  color: var(--pp-danger);
}

.pp-panel-empty {
  padding: 16px 12px;
  border: 1px dashed var(--pp-divider);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font-size: 13px;
  text-align: center;
}

.pp-corner-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding-top: 6px;
}

.pp-settings-panel .pp-corner-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 0 8px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font-size: 12px;
  font-weight: 600;
  text-align: center;
}

.pp-settings-panel .pp-corner-btn:hover {
  background: var(--pp-surface-hover);
  color: var(--pp-text);
}

.pp-settings-panel .pp-corner-btn[aria-pressed="true"],
.pp-settings-panel .pp-corner-btn[data-active="true"] {
  border-color: var(--pp-accent);
  background: var(--pp-accent-soft);
  color: var(--pp-accent);
}

.pp-shortcut-list {
  display: grid;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--pp-divider);
  font-size: 12px;
}

.pp-shortcut-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--pp-text-secondary);
}

.pp-shortcut-key {
  padding: 2px 6px;
  border: 1px solid var(--pp-border);
  border-radius: 6px;
  background: var(--pp-bg);
  color: var(--pp-text);
  font: 600 11px/1.3 var(--pp-font-mono);
  white-space: nowrap;
}

.pp-settings-scope-badge {
  max-width: 170px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 8px;
  border: 1px solid var(--pp-divider);
  border-radius: var(--pp-radius-full);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font: 500 11px/1.4 var(--pp-font-mono);
}

.pp-settings-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.pp-settings-feedback {
  margin: 0;
  padding: 7px 10px;
  border: 1px solid var(--pp-border);
  border-radius: var(--pp-radius-sm);
  background: var(--pp-bg);
  color: var(--pp-text-secondary);
  font-size: 12px;
  line-height: 1.35;
}

.pp-settings-feedback[data-tone="error"] {
  border-color: var(--pp-danger);
  background: var(--pp-danger-soft);
  color: var(--pp-danger);
}

.pp-settings-feedback[data-tone="success"] {
  border-color: var(--pp-accent);
  background: var(--pp-accent-soft);
  color: var(--pp-accent);
}

.pp-settings-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px 14px;
  border-top: 1px solid var(--pp-divider);
  background: var(--pp-surface);
}

.pp-settings-footer-note {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--pp-text-secondary);
}

@media (forced-colors: active) {
  .pp-setting-swatch > span { forced-color-adjust: none; }
  .pp-settings-tabs button[aria-selected="true"],
  .pp-setting-switch[aria-checked="true"] .pp-switch-track { outline: 1px solid Highlight; }
  .pp-switch-track { border: 1px solid ButtonText; }
  .pp-switch-track::after { background: ButtonText; }
}

@media (prefers-reduced-motion: reduce) {
  [data-pageprobe-ui].pp-settings-panel[data-open] { transition: none; translate: none; }
  .pp-settings-panel *, .pp-settings-panel *::before, .pp-settings-panel *::after { transition: none; }
  .pp-setting-swatch:hover > span { scale: none; }
}
`;
