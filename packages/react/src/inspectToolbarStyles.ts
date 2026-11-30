export const toolbarStyles: string = `
[data-pageprobe-ui].pp-inspect-toolbar {
  --pp-collapsed-size: 48px;
  --pp-toolbar-inline-padding: calc(var(--pp-space-1) + 2px);
  --pp-expanded-height: calc(var(--pp-copy-height) + 2 * var(--pp-space-1) + 2px);
  --pp-expanded-width: calc(var(--pp-tools-width, 0px) + var(--pp-toolbar-control-size) +
    2 * var(--pp-toolbar-inline-padding) + var(--pp-space-1) + 2px);
  --pp-toolbar-shell-height: calc(var(--pp-collapsed-size) +
    (var(--pp-expanded-height) - var(--pp-collapsed-size)) * var(--pp-toolbar-size-progress, 0));
  --pp-copy-height: 44px;
  --pp-toolbar-control-size: 34px;
  --pp-toolbar-icon-size: 18px;
  --pp-inspect-size: 38px;
  --pp-fade-duration: var(--pageprobe-fade-duration, var(--pp-duration-fast));

  position: fixed;
  right: max(8px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  z-index: 2147483647;
  pointer-events: auto;
  isolation: isolate;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  width: calc(var(--pp-collapsed-size) +
    (var(--pp-expanded-width) - var(--pp-collapsed-size)) * var(--pp-toolbar-size-progress, 0));
  height: var(--pp-toolbar-shell-height);
  max-width: calc(100% - 16px);
  margin: 0;
  padding: 0;
  border: 1px solid var(--pp-border);
  border-radius: calc(var(--pp-toolbar-shell-height) / 2);
  background: var(--pageprobe-toolbar-background, var(--pp-toolbar-surface));
  color: var(--pageprobe-toolbar-foreground, var(--pp-text));
  box-shadow: var(--pageprobe-toolbar-shadow, none);
  font: 400 14px/1.4 var(--pp-font);
  letter-spacing: normal;
  word-spacing: normal;
  text-transform: none;
  text-indent: 0;
  text-align: start;
  text-shadow: none;
  white-space: normal;
}

.pp-inspect-toolbar :is(div, span) {
  box-sizing: border-box;
  margin: 0;
  letter-spacing: normal;
  word-spacing: normal;
  text-transform: none;
  text-shadow: none;
}

.pp-inspect-toolbar .pp-tools {
  position: absolute;
  display: flex;
  top: 50%;
  left: var(--pp-toolbar-inline-padding);
  right: calc(var(--pp-toolbar-inline-padding) + var(--pp-toolbar-control-size) + var(--pp-space-1));
  min-width: 0;
  translate: 0 -50%;
  opacity: var(--pp-toolbar-controls-opacity, 0);
  visibility: var(--pp-toolbar-controls-visibility, hidden);
}

.pp-inspect-toolbar .pp-tools[aria-hidden="true"] { pointer-events: none; }

.pp-inspect-toolbar .pp-tools-row {
  display: inline-flex;
  flex: none;
  width: max-content;
  align-items: center;
  flex-wrap: nowrap;
  gap: 2px;
}

.pp-inspect-toolbar .pp-tool {
  display: inline-flex;
  position: relative;
  flex: none;
}

.pp-inspect-toolbar .pp-tool-divider {
  flex: 0 0 1px;
  height: 22px;
  margin-inline: var(--pp-space-1);
  background: var(--pp-border);
}

.pp-inspect-toolbar > .pp-tool {
  position: absolute;
  top: 50%;
  right: calc(var(--pp-toolbar-inline-padding) * var(--pp-toolbar-size-progress, 0));
  translate: 0 -50%;
}

.pp-inspect-toolbar > .pp-tool button,
.pp-inspect-toolbar .pp-tool[data-variant="grip"] button {
  touch-action: none;
  user-select: none;
  cursor: grab;
}

.pp-inspect-toolbar[data-expanded="true"] > .pp-tool button { cursor: pointer; }
.pp-inspect-toolbar[data-expanded="false"] > .pp-tool button:active,
.pp-inspect-toolbar .pp-tool[data-variant="grip"] button:active { cursor: grabbing; }

.pp-inspect-toolbar .pp-annotation-count {
  position: absolute;
  z-index: 1;
  top: 1px;
  right: 1px;
  opacity: var(--pp-toolbar-launcher-opacity, 1);
  min-width: 17px;
  padding: 0 3px;
  border: 1px solid var(--pp-surface);
  border-radius: 10px;
  background: var(--pp-text);
  color: var(--pp-surface);
  font: 600 11px/15px var(--pp-font);
  font-variant-numeric: tabular-nums;
  text-align: center;
  pointer-events: none;
}

.pp-inspect-toolbar button {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--pp-toolbar-control-size);
  height: var(--pp-toolbar-control-size);
  border-radius: var(--pp-radius-full);
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  word-spacing: inherit;
  text-transform: inherit;
  text-shadow: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color var(--pp-fade-duration) var(--pp-ease),
    background-color var(--pp-fade-duration) var(--pp-ease),
    opacity var(--pp-fade-duration) var(--pp-ease),
    transform var(--pp-fade-duration) var(--pp-ease);
}

.pp-inspect-toolbar > .pp-tool button {
  --pp-launcher-inner-size: calc(var(--pp-collapsed-size) - 2px);
  width: calc(var(--pp-launcher-inner-size) +
    (var(--pp-toolbar-control-size) - var(--pp-launcher-inner-size)) * var(--pp-toolbar-size-progress, 0));
  height: calc(var(--pp-launcher-inner-size) +
    (var(--pp-toolbar-control-size) - var(--pp-launcher-inner-size)) * var(--pp-toolbar-size-progress, 0));
}

.pp-inspect-toolbar .pp-tool[data-variant="inspect"] button {
  width: var(--pp-inspect-size);
  height: var(--pp-inspect-size);
}

.pp-inspect-toolbar .pp-tool[data-variant="grip"] button,
.pp-inspect-toolbar[data-expanded="true"] > .pp-tool button {
  color: var(--pageprobe-toolbar-muted, var(--pp-text-muted));
}

.pp-inspect-toolbar .pp-tool[data-variant="copy"] button {
  gap: var(--pp-space-2);
  width: auto;
  height: var(--pp-copy-height);
  padding-inline: var(--pp-space-3);
  background: var(--pp-toolbar-copy);
  color: var(--pp-toolbar-copy-text);
  font-weight: 500;
}

.pp-inspect-toolbar .pp-copy-label {
  display: flex;
  align-items: center;
  gap: var(--pp-space-2);
  white-space: nowrap;
}

.pp-inspect-toolbar .pp-copy-count {
  display: grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding-inline: var(--pp-space-1);
  border-radius: var(--pp-radius-full);
  background: var(--pp-toolbar-copy-count);
  font-size: var(--pp-text-xs);
  font-variant-numeric: tabular-nums;
}

.pp-inspect-toolbar button svg {
  display: block;
  flex: none;
  width: var(--pp-toolbar-icon-size);
  height: var(--pp-toolbar-icon-size);
}

.pp-inspect-toolbar .pp-toggle-icons {
  display: grid;
  flex: none;
  pointer-events: none;
  rotate: var(--pp-toolbar-icon-rotation, 0deg);
}

.pp-inspect-toolbar .pp-toggle-icons > svg { grid-area: 1 / 1; }
.pp-inspect-toolbar .pp-toggle-icons > svg:first-child {
  opacity: var(--pp-toolbar-launcher-opacity, 1);
}
.pp-inspect-toolbar .pp-toggle-icons > svg:last-child {
  opacity: var(--pp-toolbar-close-icon-opacity, 0);
}

.pp-inspect-toolbar .pp-tools button:is([aria-expanded="true"], [aria-pressed="true"], [data-active]) {
  color: var(--pp-accent);
  background: var(--pageprobe-toolbar-active, var(--pp-accent-soft));
}

.pp-inspect-toolbar .pp-tool[data-variant="inspect"] button[aria-pressed="true"] {
  background: var(--pageprobe-toolbar-active, var(--pp-toolbar-inspect));
  color: var(--pp-toolbar-inspect-text);
}

.pp-inspect-toolbar .pp-tool[data-variant="copy"] button:disabled,
.pp-inspect-toolbar button:disabled {
  color: var(--pageprobe-toolbar-muted, var(--pp-text-secondary));
  opacity: .6;
  cursor: default;
}

@media (hover: hover) {
  .pp-inspect-toolbar[data-expanded="false"]:has(> .pp-tool button:hover) {
    background: var(--pageprobe-toolbar-hover, var(--pp-surface-hover));
  }

  .pp-inspect-toolbar .pp-tools .pp-tool button:enabled:not(:is([aria-expanded="true"], [aria-pressed="true"], [data-active])):hover,
  .pp-inspect-toolbar[data-expanded="true"] > .pp-tool button:hover {
    background: var(--pageprobe-toolbar-hover, var(--pp-surface-hover));
  }

  .pp-inspect-toolbar .pp-tool[data-variant="copy"] button:enabled:not([data-active]):hover {
    background: color-mix(in srgb, var(--pp-toolbar-copy), var(--pp-toolbar-copy-text) 8%);
  }

  .pp-inspect-toolbar .pp-tool[data-variant="inspect"] button[aria-pressed="true"]:hover {
    background: color-mix(in srgb, var(--pageprobe-toolbar-active, var(--pp-toolbar-inspect)), var(--pp-toolbar-inspect-text) 8%);
  }

  .pp-inspect-toolbar .pp-tool[data-destructive] button:enabled:hover {
    color: var(--pp-danger);
    background: var(--pp-surface-hover);
    opacity: 1;
  }
}

.pp-inspect-toolbar button:enabled:active { transform: scale(.96); }

.pp-inspect-toolbar button:focus-visible {
  outline: 2px solid var(--pageprobe-toolbar-focus, var(--pp-accent));
  outline-offset: -2px;
}

.pp-inspect-toolbar .pp-tool-tip {
  position: absolute;
  z-index: 2;
  bottom: calc(100% + 12px);
  left: 50%;
  translate: -50% 0;
  padding: 6px 9px;
  border-radius: 8px;
  background: var(--pp-text);
  color: var(--pp-surface);
  box-shadow: var(--pp-shadow-sm);
  font: 600 12px/1.35 var(--pp-font);
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: scale(.96);
  transition: opacity var(--pp-fade-duration), transform var(--pp-fade-duration);
}

.pp-inspect-toolbar .pp-tools {
  max-width: calc(100vw - 16px);
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.pp-inspect-toolbar .pp-tools::-webkit-scrollbar { display: none; }

.pp-inspect-toolbar > .pp-tool .pp-tool-tip { left: auto; right: 0; translate: none; }

.pp-inspect-toolbar[data-settings-open="false"] .pp-tool:has(button:focus-visible) .pp-tool-tip {
  opacity: 1;
  transform: none;
  transition-delay: 220ms;
}

@media (hover: hover) {
  .pp-inspect-toolbar[data-settings-open="false"] .pp-tool:hover .pp-tool-tip {
    opacity: 1;
    transform: none;
    transition-delay: 220ms;
  }
}

.pp-inspect-toolbar[data-settings-open="true"] .pp-tool-tip { visibility: hidden; }

.pp-inspect-toolbar .pp-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (forced-colors: active) {
  .pp-inspect-toolbar button:is([aria-expanded="true"], [aria-pressed="true"], [data-active]) { border: 1px solid Highlight; }
  .pp-inspect-toolbar button:disabled { color: GrayText; }
  .pp-inspect-toolbar .pp-tool-tip { border: 1px solid ButtonText; }
}

@media (prefers-reduced-motion: reduce) {
  [data-pageprobe-ui].pp-inspect-toolbar {
    --pp-fade-duration: 0ms;
  }
}
`;
