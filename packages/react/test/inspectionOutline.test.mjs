import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InspectionOutline } from "../dist/InspectionOutline.js";
import { ShadowOverlay } from "../dist/ShadowOverlay.js";
import { hoverInspectorStyles, inspectCursorStyles } from "../dist/hoverInspectorStyles.js";
import { outlineStyles, overlayHostStyles } from "../dist/outlineStyles.js";

test("InspectionOutline renders corner brackets and clipped state", () => {
  const target = { localName: "button" };
  const markup = renderToStaticMarkup(
    createElement(InspectionOutline, {
      target,
      bounds: { left: 20, top: 30, right: 140, bottom: 70, width: 120, height: 40 },
      clip: { top: 0, left: 0, right: 800, bottom: 600 },
      selected: true,
      radius: "8px",
    }),
  );

  assert.match(markup, /class="pp-outline-clip"/);
  assert.doesNotMatch(markup, /data-clipped="true"/);
  assert.match(markup, /class="pp-inspection-outline" data-selected="true"/);
  assert.match(markup, /data-state="selected"/);
  assert.match(markup, /border-radius:8px/);
  assert.match(markup, /data-corner="tl"/);
  assert.match(markup, /data-corner="tr"/);
  assert.match(markup, /data-corner="bl"/);
  assert.match(markup, /data-corner="br"/);

  const clippedMarkup = renderToStaticMarkup(
    createElement(InspectionOutline, {
      target,
      bounds: { left: 20, top: 30, right: 140, bottom: 70, width: 120, height: 40 },
      clip: { top: 100, left: 0, right: 800, bottom: 600 },
    }),
  );
  assert.match(clippedMarkup, /data-clipped="true"/);
});

test("overlay styles isolate shadow host, separate cursor rule, and define corner brackets", () => {
  assert.match(overlayHostStyles, /:host\s*\{[\s\S]*all:\s*initial;/);
  assert.match(outlineStyles, /\.pp-outline-corner\[data-corner="tl"\]/);
  assert.match(outlineStyles, /@media\s*\(forced-colors:\s*active\)/);
  assert.match(inspectCursorStyles, /cursor:\s*crosshair\s*!important/);
  assert.doesNotMatch(hoverInspectorStyles, /cursor:\s*crosshair/);
});

test("ShadowOverlay is SSR-safe when document is unavailable", () => {
  const markup = renderToStaticMarkup(
    createElement(
      ShadowOverlay,
      {
        appearance: { "data-theme": "dark", "data-accent": "azure" },
        styles: overlayHostStyles,
      },
      createElement("div", null, "overlay"),
    ),
  );
  assert.equal(markup, "");
});
