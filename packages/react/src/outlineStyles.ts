export const overlayHostStyles: string = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  pointer-events: none;
  display: block;
}
`;

export const outlineStyles: string = `
.pp-outline-clip {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
  box-sizing: border-box;
}

.pp-outline-clip[data-clipped="true"] {
  visibility: hidden;
}

.pp-hover-inspector[data-accent="azure"],
.pp-annotation-layer[data-accent="azure"] {
  --pp-outline-accent: var(--pp-marker-green);
}

.pp-hover-inspector[data-accent="azure"][data-theme="dark"],
.pp-annotation-layer[data-accent="azure"][data-theme="dark"] {
  --pp-outline-accent: color-mix(in srgb, var(--pp-marker-green) 60%, var(--pp-toolbar-lime));
}

.pp-inspection-outline {
  --pp-outline-ink: var(--pp-outline-accent, var(--pp-selection-border));
  --pp-outline-tint: 7%;
  --pp-outline-dash: 68%;
  --pp-outline-corner: 2px;

  position: absolute;
  box-sizing: border-box;
  pointer-events: none;
  border-radius: var(--pp-radius-sm);
  background-color: color-mix(in srgb, var(--pp-outline-ink) var(--pp-outline-tint), transparent);
  transition: background-color var(--pp-duration-fast) var(--pp-ease);
}

.pp-inspection-outline[data-state="selected"] {
  --pp-outline-tint: 12%;
  --pp-outline-dash: 95%;
  --pp-outline-corner: 2.5px;
}

.pp-inspection-outline[data-state="saved"] {
  --pp-outline-tint: 3%;
  --pp-outline-dash: 48%;
  --pp-outline-corner: 1.5px;
}

.pp-inspection-outline::before {
  content: "";
  position: absolute;
  inset: 0;
  border: 1px dashed color-mix(in srgb, var(--pp-outline-ink) var(--pp-outline-dash), transparent);
  border-radius: inherit;
  pointer-events: none;
}

.pp-outline-corner {
  position: absolute;
  box-sizing: border-box;
  width: min(13px, 40%);
  height: min(13px, 40%);
  border: 0 solid var(--pp-outline-ink);
  pointer-events: none;
}

.pp-inspection-outline[data-state="saved"] .pp-outline-corner { opacity: .74; }

.pp-outline-corner[data-corner="tl"] {
  top: 0;
  left: 0;
  border-top-width: var(--pp-outline-corner);
  border-left-width: var(--pp-outline-corner);
  border-top-left-radius: inherit;
}

.pp-outline-corner[data-corner="tr"] {
  top: 0;
  right: 0;
  border-top-width: var(--pp-outline-corner);
  border-right-width: var(--pp-outline-corner);
  border-top-right-radius: inherit;
}

.pp-outline-corner[data-corner="bl"] {
  bottom: 0;
  left: 0;
  border-bottom-width: var(--pp-outline-corner);
  border-left-width: var(--pp-outline-corner);
  border-bottom-left-radius: inherit;
}

.pp-outline-corner[data-corner="br"] {
  bottom: 0;
  right: 0;
  border-bottom-width: var(--pp-outline-corner);
  border-right-width: var(--pp-outline-corner);
  border-bottom-right-radius: inherit;
}

@media (prefers-reduced-motion: reduce) {
  .pp-inspection-outline { transition: none; }
}

@media (forced-colors: active) {
  .pp-inspection-outline {
    outline: 1px solid Highlight;
    outline-offset: -1px;
  }
  .pp-outline-corner {
    border-color: Highlight;
  }
}
`;
