export const inspectCursorStyles: string = `
:root, :root *:not([data-pageprobe-ui], [data-pageprobe-ui] *) { cursor: crosshair !important; }
`;

export const hoverInspectorStyles: string = `
[data-pageprobe-ui].pp-hover-inspector {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  pointer-events: none;
}
.pp-hover-inspector * { pointer-events: none; box-sizing: border-box; }

.pp-hover-inspector .pp-hover-tooltip {
  position: absolute;
  inset: 0 auto auto 0;
  display: grid;
  grid-template-columns: auto minmax(0, auto) auto;
  align-items: center;
  gap: var(--pp-space-1) var(--pp-space-2);
  width: max-content;
  max-width: min(460px, calc(100vw - var(--pp-space-2)));
  padding: 5px var(--pp-space-2) 5px 5px;
  border: 1px solid color-mix(in srgb, var(--pp-graphite), var(--pp-graphite-muted) 22%);
  border-radius: var(--pp-radius-xl);
  background: var(--pp-graphite);
  color: var(--pp-graphite-text);
  font: 400 var(--pp-text-xs)/1.4 var(--pp-font);
}

.pp-hover-inspector .pp-layer-icon {
  display: grid;
  width: 23px;
  height: 23px;
  place-items: center;
  border-radius: var(--pp-radius-md);
  background: var(--pp-toolbar-lime);
  color: var(--pp-graphite);
}

.pp-hover-inspector .pp-layer-identity {
  display: flex;
  align-items: baseline;
  gap: var(--pp-space-1);
  min-width: 0;
}

.pp-hover-inspector :is(.pp-layer-selector, .pp-layer-type) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pp-hover-inspector .pp-layer-selector { font-family: var(--pp-font-mono); }

.pp-hover-inspector .pp-layer-selector strong {
  color: var(--pp-toolbar-lime);
  font-weight: 700;
}

.pp-hover-inspector .pp-layer-type { color: var(--pp-graphite-muted); }

.pp-hover-inspector .pp-layer-size {
  padding-inline-start: var(--pp-space-2);
  border-inline-start: 1px solid color-mix(in srgb, var(--pp-graphite), var(--pp-graphite-muted) 30%);
  font-family: var(--pp-font-mono);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.pp-hover-inspector .pp-layer-properties {
  grid-column: 2 / -1;
  color: var(--pp-graphite-muted);
  font-size: 11px;
  overflow-wrap: anywhere;
}
`;
