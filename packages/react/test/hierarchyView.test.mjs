import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import {
  ElementHierarchyView,
  flattenDomHierarchy,
  formatComponentLabel,
} from "../dist/ElementHierarchyView.js";

function sampleHierarchy({ resolvedComponent = false, withParent = true, withChildren = true } = {}) {
  const child = {
    refKey: "el-child",
    label: "span.badge",
    tagName: "span",
    className: "badge",
    locator: { selector: "button#cta > span", tagName: "span" },
    isShadowHost: false,
    childCount: 0,
    truncatedChildren: false,
    component: { name: null, status: "unknown", source: "none" },
    children: [],
  };
  const parent = {
    refKey: "el-parent",
    label: "div.actions",
    tagName: "div",
    className: "actions",
    locator: { selector: "div.actions", tagName: "div" },
    isShadowHost: true,
    childCount: 3,
    truncatedChildren: false,
    component: resolvedComponent
      ? { name: "ActionRow", status: "resolved", framework: "react", source: "adapter" }
      : { name: null, status: "unknown", source: "none" },
  };
  const currentComponent = resolvedComponent
    ? { name: "PrimaryButton", status: "resolved", framework: "react", source: "adapter" }
    : { name: null, status: "unknown", source: "none" };

  return {
    target: {
      refKey: "el-target",
      label: "button#cta",
      tagName: "button",
      id: "cta",
      locator: { selector: "#cta", tagName: "button", id: "cta" },
      isShadowHost: false,
      childCount: withChildren ? 5 : 0,
      truncatedChildren: withChildren,
      component: currentComponent,
      children: withChildren ? [child] : [],
    },
    ancestors: withParent ? [parent] : [],
    ancestorsTruncated: false,
    totalCapturedNodes: 1 + (withParent ? 1 : 0) + (withChildren ? 1 : 0),
    truncatedTree: withChildren,
    componentHierarchy: {
      current: currentComponent,
      ancestors: resolvedComponent
        ? [
            { name: "HeroSection", status: "resolved", framework: "react", source: "adapter" },
            { name: null, status: "unknown", source: "none" },
          ]
        : [],
      truncatedAncestors: false,
    },
  };
}

test("ElementHierarchyView explicitly marks unknown component names and disables missing parent/child navigation", () => {
  assert.equal(formatComponentLabel({ name: null, status: "unknown", source: "none" }), "Unknown");
  assert.equal(
    formatComponentLabel({ name: "Card", status: "resolved", framework: "react", source: "adapter" }),
    "Card (react)",
  );

  const leafHierarchy = sampleHierarchy({ resolvedComponent: false, withParent: false, withChildren: false });
  const leafMarkup = renderToStaticMarkup(
    createElement(ElementHierarchyView, {
      hierarchy: leafHierarchy,
      defaultExpanded: true,
      onSelectNode: () => {},
    }),
  );

  assert.match(leafMarkup, /Component:\s*<strong>Unknown<\/strong>/);
  assert.match(leafMarkup, /Unknown \(no reliable adapter metadata available\)/);
  assert.match(leafMarkup, /disabled=""[^>]*aria-label="No parent element"|aria-label="No parent element"[^>]*disabled=""/);
  assert.match(leafMarkup, /disabled=""[^>]*aria-label="No child element"|aria-label="No child element"[^>]*disabled=""/);
  assert.match(leafMarkup, /aria-current="true"/);
});

test("ElementHierarchyView renders distinct framework components, DOM structure, bounded badges, and parent/child controls", () => {
  const hierarchy = sampleHierarchy({ resolvedComponent: true, withParent: true, withChildren: true });
  const rows = flattenDomHierarchy(hierarchy);
  assert.deepEqual(
    rows.map((row) => `${row.role}:${row.depth}:${row.node.label}`),
    ["ancestor:0:div.actions", "current:1:button#cta", "child:2:span.badge"],
  );

  const markup = renderToStaticMarkup(
    createElement(ElementHierarchyView, {
      hierarchy,
      defaultExpanded: true,
      onSelectNode: () => {},
    }),
  );

  assert.match(markup, /Component:\s*<strong>PrimaryButton \(react\)<\/strong>/);
  assert.match(markup, /aria-label="Select parent div\.actions"/);
  assert.match(markup, /aria-label="Select child span\.badge"/);
  assert.match(markup, /Framework components/);
  assert.match(markup, /HeroSection \(react\)/);
  assert.match(markup, /DOM structure/);
  assert.match(markup, />shadow</);
  assert.match(markup, />\+5</);
  assert.match(markup, /Showing 3 bounded DOM nodes/);
});

test("AnnotationPopover integrates ElementHierarchyView when hierarchy is provided", () => {
  const hierarchy = sampleHierarchy({ resolvedComponent: false });
  const markup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "button#cta",
      element: {
        htmlTagName: "button",
        id: "cta",
        computedStyles: { display: "inline-flex" },
      },
      hierarchy,
      defaultHierarchyExpanded: true,
      initialComment: "",
      onSelectHierarchyNode: () => {},
      onSave: () => {},
      onCancel: () => {},
    }),
  );

  assert.match(markup, /pp-hierarchy-view/);
  assert.match(markup, /aria-label="Toggle component and DOM hierarchy"/);
  assert.match(markup, /DOM ancestors and children/);
});
