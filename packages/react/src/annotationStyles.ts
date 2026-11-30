export const annotationStyles: string = `
[data-pageprobe-ui].pp-annotation-layer {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  isolation: isolate;
  pointer-events: none;
  color: var(--pageprobe-annotation-text, var(--pp-text));
  font: 500 var(--pp-text-md)/1.4 var(--pp-font);
}

[data-pageprobe-ui].pp-hover-inspector.pp-annotation-outlines { z-index: 0; }
.pp-annotation-layer .pp-annotation-area {
  position: absolute;
  border: 1px dashed var(--pp-outline-accent, var(--pp-selection-border));
  border-radius: var(--pp-radius-sm);
  background: color-mix(in srgb, var(--pp-outline-accent, var(--pp-selection-border)) 7%, transparent);
  transition: border-color var(--pp-duration-fast) var(--pp-ease), background-color var(--pp-duration-fast) var(--pp-ease);
}

.pp-annotation-layer .pp-annotation-area[data-selected] {
  background: color-mix(in srgb, var(--pp-outline-accent, var(--pp-selection-border)) 12%, transparent);
}

.pp-annotation-layer .pp-annotation-area[data-saved]:not([data-selected]) {
  border-color: color-mix(in srgb, var(--pp-outline-accent, var(--pp-selection-border)) 48%, transparent);
  background: color-mix(in srgb, var(--pp-outline-accent, var(--pp-selection-border)) 3%, transparent);
}

.pp-annotation-layer .pp-annotation-area[data-preview] {
  border-width: 2px;
}

.pp-annotation-layer .pp-annotation-marker,
.pp-annotation-layer .pp-annotation-visibility,
.pp-annotation-layer .pp-annotation-disclosure,
.pp-annotation-layer .pp-priority-pill,
.pp-annotation-layer .pp-annotation-actions button {
  all: unset;
  box-sizing: border-box;
  display: inline-grid;
  place-items: center;
  text-align: center;
  cursor: pointer !important;
  font: inherit;
}

.pp-annotation-layer .pp-annotation-marker {
  position: absolute;
  z-index: 1;
  width: calc(var(--pp-space-3) * 2);
  height: calc(var(--pp-space-3) * 2);
  border: 1px solid color-mix(in srgb, var(--pp-outline-accent, var(--pp-selection-border)) 45%, var(--pp-graphite));
  border-radius: var(--pp-radius-md);
  background: var(--pp-graphite);
  color: var(--pageprobe-annotation-accent, var(--pp-toolbar-lime));
  font-size: var(--pp-text-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  pointer-events: auto;
  transition: border-color var(--pp-duration-fast) var(--pp-ease), background-color var(--pp-duration-fast) var(--pp-ease);
}

.pp-annotation-layer .pp-annotation-marker[data-selected] {
  z-index: 2;
  border-color: var(--pp-toolbar-lime);
  background: color-mix(in srgb, var(--pp-graphite), var(--pp-toolbar-lime) 14%);
}

@media (hover: hover) {
  .pp-annotation-layer .pp-annotation-marker:hover { border-color: var(--pp-toolbar-lime); }
}

.pp-annotation-layer .pp-annotation-popover {
  --pp-editor-accent: var(--pp-success);
  --pp-editor-accent-ink: var(--pp-text);
  --pp-editor-card: var(--pp-surface);
  --pp-editor-control: var(--pp-surface-hover);

  position: absolute;
  z-index: 3;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: min(var(--pp-popover-width), var(--pp-editor-width, calc(100% - var(--pp-space-4))));
  max-height: var(--pp-editor-height, calc(100% - var(--pp-space-4)));
  margin: 0;
  padding: var(--pp-space-3);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--pp-border) transparent;
  border: 1px solid var(--pageprobe-annotation-border, var(--pp-border));
  border-radius: var(--pp-space-4);
  background: var(--pageprobe-annotation-panel, var(--pp-toolbar-surface));
  color: var(--pageprobe-annotation-text, var(--pp-text));
  box-shadow: none;
  pointer-events: auto;
  cursor: default !important;
}

.pp-annotation-layer[data-theme="dark"] .pp-annotation-popover {
  --pp-editor-accent: var(--pp-toolbar-lime);
  --pp-editor-accent-ink: var(--pp-accent-foreground);
  --pp-editor-card: color-mix(in srgb, var(--pp-surface), var(--pp-accent) 5%);
}

.pp-annotation-layer .pp-annotation-popover[data-exiting] { pointer-events: none; }

.pp-annotation-layer .pp-annotation-heading {
  display: flex;
  align-items: center;
  gap: var(--pp-space-2);
  flex: none;
  margin-bottom: var(--pp-space-3);
}

.pp-annotation-layer .pp-annotation-element-icon {
  display: grid;
  place-items: center;
  flex: 0 0 32px;
  height: 32px;
  border-radius: var(--pp-radius-lg);
  background: color-mix(in srgb, var(--pp-editor-accent) 12%, var(--pp-editor-card));
  color: var(--pp-editor-accent);
}

.pp-annotation-layer .pp-annotation-heading-copy {
  flex: 1;
  min-width: 0;
}

.pp-annotation-layer .pp-annotation-title {
  display: flex;
  align-items: center;
  gap: var(--pp-space-1);
  font: 600 var(--pp-text-lg)/1.3 var(--pp-font);
}

.pp-annotation-layer .pp-annotation-label,
.pp-annotation-layer .pp-annotation-context[data-selection="group"] {
  margin: 0;
  padding: 0;
  background: transparent;
}

.pp-annotation-layer .pp-annotation-selector code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-annotation-layer .pp-annotation-number,
.pp-annotation-layer .pp-annotation-dimensions {
  flex: none;
  color: var(--pp-text-secondary);
  font-size: var(--pp-text-xs);
  font-variant-numeric: tabular-nums;
}

.pp-annotation-layer .pp-annotation-visibility,
.pp-annotation-layer .pp-annotation-disclosure {
  width: var(--pp-control-size);
  height: var(--pp-control-size);
  flex: none;
  border-radius: var(--pp-radius-lg);
  background: var(--pp-editor-card);
  color: var(--pp-text-secondary);
  transition: background-color var(--pp-duration-fast) var(--pp-ease), color var(--pp-duration-fast) var(--pp-ease);
}

.pp-annotation-layer :is(.pp-annotation-visibility, .pp-annotation-disclosure):hover {
  background: var(--pp-editor-control);
}

.pp-annotation-layer .pp-annotation-visibility[aria-pressed="true"] { color: var(--pp-editor-accent); }

.pp-annotation-layer :is(.pp-annotation-visibility, .pp-annotation-disclosure) svg {
  width: var(--pp-icon-size);
  height: var(--pp-icon-size);
  transition: transform var(--pp-duration-normal) var(--pp-ease);
}

.pp-annotation-layer .pp-annotation-disclosure[aria-expanded="true"] svg { transform: rotate(180deg); }

.pp-annotation-layer .pp-annotation-context {
  flex: none;
  margin-bottom: var(--pp-space-3);
  padding: var(--pp-space-2);
  border-radius: var(--pp-radius-xl);
  background: var(--pp-editor-card);
}

.pp-annotation-layer .pp-annotation-selector {
  display: flex;
  align-items: center;
  gap: var(--pp-space-2);
  min-height: 22px;
  color: var(--pp-editor-accent);
  font: 500 var(--pp-text-xs)/1.5 var(--pp-font-mono);
}

.pp-annotation-layer .pp-annotation-selector svg {
  flex: none;
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-annotation-selector :is(.pp-syntax-tag, .pp-syntax-value) { color: inherit; }

.pp-annotation-layer :is(.pp-annotation-details, .pp-hierarchy-disclosure) { overflow: hidden; }

.pp-annotation-layer .pp-annotation-details-content {
  min-height: 0;
  max-height: 147px;
  padding-top: var(--pp-space-2);
  overflow: auto;
  overscroll-behavior: contain;
}

.pp-annotation-layer .pp-element-details {
  padding: var(--pp-space-2);
  border-radius: var(--pp-radius-md);
  background: var(--pp-input-bg);
  font: 500 var(--pp-text-xs)/1.6 var(--pp-font-mono);
  overflow-wrap: anywhere;
}

.pp-annotation-layer .pp-element-token { font: inherit; }
.pp-annotation-layer .pp-syntax-tag { color: var(--pp-code-selector); }
.pp-annotation-layer .pp-syntax-property { color: var(--pp-code-property); }
.pp-annotation-layer .pp-syntax-value { color: var(--pp-code-value); }
.pp-annotation-layer .pp-element-properties { margin: var(--pp-space-1) 0 0; }
.pp-annotation-layer .pp-element-properties > div { display: flex; gap: .65ch; }
.pp-annotation-layer .pp-element-properties dd { margin: 0; }
.pp-annotation-layer .pp-annotation-details-content:focus-visible {
  outline: 2px solid var(--pp-editor-accent, var(--pp-accent));
  outline-offset: -2px;
}

.pp-annotation-layer .pp-annotation-members {
  display: flex;
  flex-wrap: wrap;
  gap: var(--pp-space-1);
  max-height: 68px;
  overflow: auto;
  list-style: none;
  margin: 0 0 var(--pp-space-2);
  padding: 0;
  font: 500 var(--pp-text-xs)/1.4 var(--pp-font-mono);
}

.pp-annotation-layer .pp-annotation-members li {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 1px solid var(--pageprobe-annotation-border, var(--pp-border));
  border-radius: var(--pp-radius-sm);
  padding: calc(var(--pp-space-1) / 2) var(--pp-space-1);
}

.pp-annotation-layer :is(textarea, .pp-annotation-group-name) {
  box-sizing: border-box;
  flex-shrink: 0;
  width: 100%;
  margin: 0;
  padding: var(--pp-space-2);
  border: 1px solid var(--pageprobe-annotation-border, var(--pp-input-border));
  border-radius: var(--pp-radius-md);
  background: var(--pp-input-bg);
  color: var(--pageprobe-annotation-text, var(--pp-text));
  font: inherit;
  cursor: text !important;
}

.pp-annotation-layer .pp-annotation-feedback-label {
  display: block;
  margin-bottom: var(--pp-space-1);
  font-weight: 600;
}

.pp-annotation-layer .pp-annotation-feedback {
  flex: none;
  border: 1px solid var(--pageprobe-annotation-border, var(--pp-input-border));
  border-radius: var(--pp-radius-xl);
  background: var(--pp-input-bg);
}

.pp-annotation-layer .pp-annotation-feedback:focus-within { border-color: var(--pp-text-muted); }

.pp-annotation-layer .pp-annotation-feedback textarea {
  display: block;
  min-height: 78px;
  max-height: min(160px, max(78px, calc(var(--pp-editor-height, 100vh) * .4)));
  padding: var(--pp-space-1) var(--pp-space-2);
  border: 0;
  background: transparent;
  resize: none;
}

.pp-annotation-layer :is(textarea, .pp-annotation-group-name)::placeholder { color: var(--pp-text-secondary); }

.pp-annotation-layer .pp-annotation-feedback textarea:focus-visible {
  outline: none;
  box-shadow: none;
}

.pp-annotation-layer .pp-annotation-error {
  margin: var(--pp-space-1) 0 0;
  color: var(--pageprobe-annotation-danger, var(--pp-danger));
  font-size: var(--pp-text-xs);
}

.pp-annotation-layer .pp-annotation-resolution {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--pp-space-1);
  margin: 0 0 var(--pp-space-2);
  padding: var(--pp-space-1) var(--pp-space-2);
  border: 1px solid var(--pageprobe-annotation-danger, var(--pp-danger));
  border-radius: var(--pp-radius-sm);
  background: var(--pp-danger-soft);
  color: var(--pageprobe-annotation-text, var(--pp-text));
  font-size: var(--pp-text-xs);
}

.pp-annotation-layer .pp-annotation-resolution-badge {
  color: var(--pageprobe-annotation-danger, var(--pp-danger));
  font-weight: 700;
}

.pp-annotation-layer .pp-annotation-resolution-note {
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-annotation-group-name {
  margin-top: var(--pp-space-2);
}

.pp-annotation-layer .pp-annotation-priority,
.pp-annotation-layer .pp-annotation-feedback-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--pp-space-2);
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-annotation-priority {
  flex: none;
  flex-wrap: wrap;
  margin-top: var(--pp-space-2);
}

.pp-annotation-layer .pp-annotation-feedback-footer {
  min-height: 25px;
  padding: 0 var(--pp-space-2) var(--pp-space-1);
  color: var(--pp-text-muted);
  font-size: var(--pp-text-xs);
}

.pp-annotation-layer .pp-annotation-count-text { font-variant-numeric: tabular-nums; }

.pp-annotation-layer .pp-priority-pills {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: var(--pp-radius-lg);
  background: var(--pp-editor-card);
}

.pp-annotation-layer .pp-priority-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 24px;
  padding-inline: 5px;
  border-radius: var(--pp-radius-md);
  color: var(--pp-text-secondary);
  font-size: var(--pp-text-xs);
  transition: background-color var(--pp-duration-fast) var(--pp-ease), color var(--pp-duration-fast) var(--pp-ease);
}

.pp-annotation-layer .pp-priority-pill::before {
  content: "";
  flex: 0 0 6px;
  height: 6px;
  border-radius: var(--pp-radius-full);
  background: var(--pp-priority-indicator);
}

.pp-annotation-layer .pp-priority-pill[data-priority="low"] { --pp-priority-indicator: var(--pp-success); }
.pp-annotation-layer .pp-priority-pill[data-priority="medium"] { --pp-priority-indicator: var(--pp-warning); }
.pp-annotation-layer .pp-priority-pill[data-priority="high"] { --pp-priority-indicator: var(--pp-danger); }

.pp-annotation-layer .pp-priority-pill:is(:hover, [aria-pressed="true"]) {
  background: var(--pp-editor-control);
  color: var(--pp-text);
}

.pp-annotation-layer .pp-screenshot-reserved {
  all: unset;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: inherit;
  font: inherit;
}

.pp-annotation-layer .pp-screenshot-reserved svg { width: 13px; height: 13px; }

.pp-annotation-layer .pp-screenshot-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.pp-annotation-layer .pp-annotation-actions {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--pp-space-1);
  margin-top: var(--pp-space-4);
  padding-top: var(--pp-space-3);
  border-top: 1px solid var(--pp-divider);
}

.pp-annotation-layer .pp-annotation-actions button {
  display: inline-flex;
  align-items: center;
  gap: var(--pp-space-1);
  min-height: 34px;
  padding-inline: var(--pp-space-2);
  border-radius: var(--pp-radius-lg);
  transition: background-color var(--pp-duration-fast) var(--pp-ease), opacity var(--pp-duration-fast) var(--pp-ease);
}

.pp-annotation-layer .pp-annotation-actions button:enabled:hover {
  background: var(--pp-surface-hover);
}

.pp-annotation-layer .pp-annotation-actions .pp-annotation-submit {
  padding-inline: var(--pp-space-3);
  background: var(--pp-toolbar-lime);
  color: var(--pp-editor-accent-ink);
  font-weight: 650;
}

.pp-annotation-layer .pp-annotation-actions .pp-annotation-submit:enabled:hover {
  background: color-mix(in srgb, var(--pp-toolbar-lime), var(--pp-editor-accent-ink) 9%);
}

.pp-annotation-layer .pp-annotation-actions button:disabled {
  opacity: .65;
  cursor: default !important;
}

.pp-annotation-layer .pp-annotation-actions .pp-annotation-cancel {
  margin-inline-end: auto;
  padding-inline: 0;
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-annotation-cancel kbd {
  padding: 2px 4px;
  border-radius: var(--pp-radius-sm);
  background: var(--pp-editor-control);
  font: 500 var(--pp-text-xs)/1.15 var(--pp-font);
}

.pp-annotation-layer .pp-annotation-actions .pp-annotation-remove {
  margin-inline-end: auto;
  color: var(--pageprobe-annotation-danger, var(--pp-danger));
}

.pp-annotation-layer :is(button, textarea, .pp-annotation-group-name):focus-visible {
  outline: 2px solid var(--pp-editor-accent, var(--pp-accent));
  outline-offset: 2px;
  box-shadow: 0 0 0 var(--pp-space-1) var(--pp-focus-ring);
}

.pp-annotation-layer .pp-hierarchy-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--pp-space-1);
}

.pp-annotation-layer .pp-annotation-selector + .pp-hierarchy-view { margin-top: var(--pp-space-2); }

.pp-annotation-layer .pp-hierarchy-component-pill {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-hierarchy-component-pill strong {
  color: var(--pp-text);
  font-weight: 600;
}

.pp-annotation-layer .pp-hierarchy-component-pill[data-status="unknown"] strong {
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-hierarchy-bar button,
.pp-annotation-layer .pp-hierarchy-node {
  all: unset;
  box-sizing: border-box;
  cursor: pointer !important;
  font: inherit;
}

.pp-annotation-layer .pp-hierarchy-bar button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 32px;
  border-radius: var(--pp-radius-md);
  background: var(--pp-editor-control);
  color: var(--pp-text);
  font-size: var(--pp-text-xs);
}

.pp-annotation-layer .pp-hierarchy-bar button svg {
  flex: none;
  color: var(--pp-text-secondary);
}

.pp-annotation-layer .pp-hierarchy-bar button:enabled:hover {
  background: var(--pp-surface-active);
}

.pp-annotation-layer .pp-hierarchy-bar button[aria-expanded="true"] {
  background: var(--pp-surface-active);
  color: var(--pp-editor-accent);
}

.pp-annotation-layer .pp-hierarchy-bar button:disabled {
  opacity: .45;
  cursor: default !important;
}

.pp-annotation-layer .pp-hierarchy-panel {
  display: grid;
  gap: var(--pp-space-2);
  max-height: 170px;
  overflow: auto;
  margin-top: var(--pp-space-2);
  padding: var(--pp-space-2);
  border-radius: var(--pp-radius-md);
  background: var(--pp-input-bg);
  font-size: var(--pp-text-xs);
}

.pp-annotation-layer .pp-hierarchy-section {
  display: grid;
  gap: 4px;
}

.pp-annotation-layer .pp-hierarchy-heading {
  margin: 0;
  color: var(--pp-text-secondary);
  font-size: var(--pp-text-xs);
  font-weight: 700;
}

.pp-annotation-layer .pp-hierarchy-components {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-family: var(--pp-font-mono);
}

.pp-annotation-layer .pp-hierarchy-component-chip {
  padding: 1px 6px;
  border: 1px solid var(--pageprobe-annotation-border, var(--pp-border));
  border-radius: var(--pp-radius-full);
  background: var(--pp-surface);
  color: var(--pp-text);
}

.pp-annotation-layer .pp-hierarchy-component-chip[data-status="unknown"] {
  color: var(--pp-text-secondary);
  font-style: italic;
}

.pp-annotation-layer .pp-hierarchy-tree {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: var(--pp-font-mono);
}

.pp-annotation-layer .pp-hierarchy-node {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 3px 6px;
  padding-inline-start: calc(6px + var(--pp-tree-depth, 0) * 10px);
  border-radius: 6px;
  color: var(--pp-text);
  text-align: start;
}

.pp-annotation-layer .pp-hierarchy-node:hover {
  background: var(--pp-surface-hover);
}

.pp-annotation-layer .pp-hierarchy-node[aria-current="true"] {
  background: var(--pp-accent-soft);
  color: var(--pageprobe-annotation-accent, var(--pp-accent));
  font-weight: 700;
}

.pp-annotation-layer .pp-hierarchy-node-label {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-annotation-layer .pp-hierarchy-node-badge {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--pageprobe-annotation-border, var(--pp-border));
  border-radius: var(--pp-radius-full);
  background: var(--pp-surface);
  color: var(--pp-text-secondary);
  font-family: var(--pp-font);
  font-size: 10px;
}

.pp-annotation-layer .pp-hierarchy-note {
  margin: 0;
  color: var(--pp-text-secondary);
  font-family: var(--pp-font);
  font-size: 11px;
}

@media (prefers-reduced-motion: reduce) {
  .pp-annotation-layer :is(.pp-annotation-area, .pp-annotation-marker, .pp-annotation-actions button,
    .pp-annotation-details, .pp-annotation-visibility, .pp-annotation-disclosure, .pp-annotation-disclosure svg, .pp-priority-pill) { transition: none; }
}
`;
