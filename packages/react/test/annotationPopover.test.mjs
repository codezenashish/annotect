import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import {
  computePopoverHorizontalLayout,
  computePopoverTop,
  DEFAULT_POPOVER_GAP,
  resolvePopoverGap,
  validateFeedbackInput,
} from "../dist/annotationPosition.js";

test("rejects empty and whitespace-only feedback while normalizing valid input", () => {
  assert.deepEqual(validateFeedbackInput(""), { valid: false, error: "Enter feedback before saving." });
  assert.deepEqual(validateFeedbackInput("   \n\t "), { valid: false, error: "Enter feedback before saving." });
  assert.deepEqual(validateFeedbackInput("  Tighten spacing  ", "   ", "high"), {
    valid: true,
    comment: "Tighten spacing",
    groupName: undefined,
    priority: "high",
  });
  assert.deepEqual(validateFeedbackInput("Align icon", "  Header actions ", undefined), {
    valid: true,
    comment: "Align icon",
    groupName: "Header actions",
    priority: undefined,
  });
});

test("clamps popover horizontally and vertically near all viewport edges", () => {
  const viewport = { left: 0, top: 0, width: 800, height: 600 };
  const gap = 8;

  // Near left edge (even negative anchor)
  const nearLeft = computePopoverHorizontalLayout({
    anchor: { left: -40 },
    popoverWidth: 276,
    viewport,
    gap,
  });
  assert.equal(nearLeft.left, 8);

  // Near right edge
  const nearRight = computePopoverHorizontalLayout({
    anchor: { left: 750 },
    popoverWidth: 276,
    viewport,
    gap,
  });
  assert.equal(nearRight.left, 800 - 276 - 8);

  // Near bottom edge flips above the anchor when there is more room above
  const topFlipped = computePopoverTop({
    anchor: { top: 520, bottom: 560 },
    popoverHeight: 220,
    viewportTop: 0,
    availableHeight: 600,
    gap,
  });
  assert.equal(topFlipped, 520 - 220 - 8);

  // Off-screen below bottom still stays clamped inside viewport
  const clampedBottom = computePopoverTop({
    anchor: { top: 650, bottom: 700 },
    popoverHeight: 220,
    viewportTop: 0,
    availableHeight: 600,
    gap,
  });
  assert.equal(clampedBottom, 600 - 220 - 8);

  // Off-screen above top stays clamped inside viewport
  const clampedTop = computePopoverTop({
    anchor: { top: -120, bottom: -40 },
    popoverHeight: 220,
    viewportTop: 0,
    availableHeight: 600,
    gap,
  });
  assert.equal(clampedTop, 8);
});

test("respects visualViewport offsets, toolbar clearance, and gap fallbacks", () => {
  assert.equal(resolvePopoverGap("12px"), 12);
  assert.equal(resolvePopoverGap(""), DEFAULT_POPOVER_GAP);
  assert.equal(resolvePopoverGap("not-a-number"), DEFAULT_POPOVER_GAP);

  const layout = computePopoverHorizontalLayout({
    anchor: { left: 500 },
    popoverWidth: 276,
    viewport: { left: 20, top: 40, width: 800, height: 600 },
    toolbarBounds: { left: 400, right: 790, top: 540 },
    gap: 8,
  });
  assert.equal(layout.left, 500);
  assert.equal(layout.availableHeight, 500);
  assert.equal(layout.maxHeight, 484);

  const centeredTop = computePopoverTop({
    anchor: undefined,
    popoverHeight: 200,
    viewportTop: 40,
    availableHeight: layout.availableHeight,
    gap: 8,
  });
  assert.equal(centeredTop, 40 + (500 - 200) / 2);
});

test("renders AnnotationPopover with details, priority, disabled Add on empty, and reserved V21 screenshot slot", () => {
  const newMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.primary",
      element: {
        htmlTagName: "button",
        id: "cta",
        cssClassName: "primary  pill",
        computedStyles: { display: "inline-flex", gap: "8px" },
      },
      dimensions: { width: 120, height: 40 },
      initialComment: "",
      onSave: () => {},
      onCancel: () => {},
    }),
  );

  assert.match(newMarkup, /role="dialog"/);
  assert.match(newMarkup, /placeholder="Describe what should change…"/);
  assert.match(newMarkup, /aria-keyshortcuts="Control\+Enter Meta\+Enter"/);
  assert.match(newMarkup, /<button type="submit" class="pp-annotation-submit" disabled=""/);
  assert.match(newMarkup, /Add annotation<\/button>/);
  assert.doesNotMatch(newMarkup, />Remove<\/button>/);
  assert.match(newMarkup, /role="group" aria-label="Priority \(optional\)"/);
  assert.doesNotMatch(newMarkup, /aria-pressed="true"/);
  assert.match(newMarkup, /data-reserved="v21"/);
  assert.match(newMarkup, /class="pp-screenshot-reserved" disabled=""/);
  assert.match(newMarkup, /Not available yet/);
  assert.match(newMarkup, /120 × 40 px/);
  assert.match(newMarkup, /pp-element-token/);
  assert.match(newMarkup, /aria-label="Character count"[^>]*>0<\/output>/);

  const editMarkup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button.primary",
      number: 3,
      element: {
        htmlTagName: "button",
        cssClassName: "   ",
        computedStyles: {},
      },
      initialComment: "Increase vertical padding",
      initialPriority: "medium",
      screenshot: { status: "unavailable" },
      onSave: () => {},
      onCancel: () => {},
      onRemove: () => {},
    }),
  );

  assert.match(editMarkup, />#3<\/span>/);
  assert.match(editMarkup, /data-priority="medium" aria-pressed="true"/);
  assert.match(editMarkup, />Save<\/button>/);
  assert.match(editMarkup, />Remove<\/button>/);
  assert.doesNotMatch(editMarkup, /pp-annotation-submit" disabled=""/);
  assert.doesNotMatch(editMarkup, /<span class="pp-syntax-value">\.<\/span>/);
});
