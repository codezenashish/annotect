import assert from "node:assert/strict";
import test from "node:test";
import { elementsInSelection, readAreaSelection, selectionBounds } from "../dist/index.js";

class Rectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
}

function element(localName, rect, { children = [], attributes = [], styles = {} } = {}) {
  const node = {
    localName,
    children,
    matches: (selector) => selector.split(", ").some((part) => part === localName || attributes.includes(part)),
    getBoundingClientRect: () => rect,
    styles: { visibility: "visible", position: "static", opacity: "1", display: "block", ...styles },
  };
  for (const child of children) child.parentElement = node;
  return node;
}

function installPage(context, children) {
  const body = element("body", new Rectangle(0, 0, 500, 500), { children });
  const browserGlobals = {
    document: { body, documentElement: { clientWidth: 500, clientHeight: 500 } },
    DOMRect: Rectangle,
    DOMRectReadOnly: Rectangle,
    HTMLSlotElement: class {},
    getComputedStyle: (target) => target.styles,
  };
  Object.assign(globalThis, browserGlobals);
  context.after(() => {
    for (const name of Object.keys(browserGlobals)) delete globalThis[name];
  });
}

test("area selection keeps relevant members in order with visible geometry relative to the marquee", (context) => {
  const icon = element("svg", new Rectangle(30, 30, 12, 12));
  const button = element("button", new Rectangle(25, 25, 35, 30), { children: [icon] });
  const image = element("img", new Rectangle(80, 25, 30, 30));
  const hidden = element("button", new Rectangle(25, 60, 30, 30), { styles: { opacity: "0" } });
  const overlay = element("div", new Rectangle(25, 60, 45, 30), { attributes: ["[data-pageprobe-ui]"] });
  const card = element("section", new Rectangle(20, 20, 80, 75), { children: [button, image, hidden, overlay] });
  installPage(context, [card]);

  const area = selectionBounds({ clientX: 100, clientY: 100 }, { clientX: 20, clientY: 20 });
  assert.deepEqual(readAreaSelection(area), [
    { target: button, relativeRect: { x: 5, y: 5, width: 35, height: 30 } },
    { target: image, relativeRect: { x: 60, y: 5, width: 30, height: 30 } },
  ]);
});

test("area selection limits group size in document order", (context) => {
  const buttons = Array.from({ length: 60 }, () => element("button", new Rectangle(10, 10, 20, 20)));
  installPage(context, buttons);

  assert.deepEqual(elementsInSelection(new Rectangle(0, 0, 50, 50)), buttons.slice(0, 50));
});

test("member geometry excludes the part clipped by a scroll container", (context) => {
  const button = element("button", new Rectangle(20, 25, 40, 30));
  const container = element("div", new Rectangle(30, 20, 40, 50), {
    children: [button],
    styles: { overflowX: "hidden", overflowY: "hidden" },
  });
  Object.assign(container, { clientLeft: 0, clientTop: 0, clientWidth: 40, clientHeight: 50 });
  installPage(context, [container]);

  assert.deepEqual(readAreaSelection(new Rectangle(25, 20, 50, 50)), [
    { target: button, relativeRect: { x: 5, y: 5, width: 30, height: 30 } },
  ]);
});

test("selectionBounds clamps out-of-viewport drag coordinates and supports reverse drags", (context) => {
  installPage(context, []);
  const bounds = selectionBounds({ clientX: 620, clientY: 540 }, { clientX: -30, clientY: -10 });
  assert.deepEqual(
    { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height },
    { left: 0, top: 0, width: 500, height: 500 },
  );
});

test("smart grouping uses >= 50% overlap for groupables and full containment for generic containers", (context) => {
  const halfMatchedButton = element("button", new Rectangle(0, 0, 100, 40)); // 50% inside x=[50..150]
  const quarterMatchedButton = element("button", new Rectangle(-25, 50, 100, 40)); // 25% inside x=[50..150]
  const partialGenericDiv = element("div", new Rectangle(0, 100, 100, 40)); // 50% inside x=[50..150] but not groupable
  const containedGenericDiv = element("div", new Rectangle(50, 150, 40, 20)); // fully inside
  installPage(context, [halfMatchedButton, quarterMatchedButton, partialGenericDiv, containedGenericDiv]);

  assert.deepEqual(elementsInSelection(new Rectangle(50, 0, 100, 200)), [
    halfMatchedButton,
    containedGenericDiv,
  ]);
});

test("partial heading overlap selects the heading without selecting its generic parent", (context) => {
  const heading = element("h1", new Rectangle(20, 20, 100, 40));
  const parent = element("div", new Rectangle(0, 0, 180, 100), { children: [heading] });
  installPage(context, [parent]);

  assert.deepEqual(elementsInSelection(new Rectangle(45, 20, 75, 40)), [heading]);
});

test("parent/child deduplication removes ancestor fallback through intermediate wrappers and keeps atomic SVG", (context) => {
  const path = element("path", new Rectangle(32, 32, 10, 10));
  const svg = element("svg", new Rectangle(30, 30, 20, 20), { children: [path] });
  const wrapper = element("div", new Rectangle(10, 10, 200, 200), { children: [svg] });
  const section = element("section", new Rectangle(20, 20, 100, 100), { children: [wrapper] });
  const fallbackSection = element("section", new Rectangle(220, 20, 60, 60), {
    children: [element("span", new Rectangle(230, 30, 10, 10), { styles: { visibility: "hidden" } })],
  });
  installPage(context, [section, fallbackSection]);

  assert.deepEqual(elementsInSelection(new Rectangle(15, 15, 300, 120)), [svg, fallbackSection]);
});

test("area selection traverses open shadow roots and slotted elements", (context) => {
  installPage(context, []);
  const slottedBtn = element("button", new Rectangle(20, 20, 30, 20));
  const slot = Object.assign(new globalThis.HTMLSlotElement(), {
    localName: "slot",
    children: [],
    matches: (selector) => selector.split(", ").includes("slot"),
    getBoundingClientRect: () => new Rectangle(20, 20, 30, 20),
    assignedElements: () => [slottedBtn],
    styles: { visibility: "visible", position: "static", opacity: "1", display: "block" },
  });
  const shadowBtn = element("button", new Rectangle(60, 20, 30, 20));
  const host = element("div", new Rectangle(10, 10, 100, 50));
  host.shadowRoot = { children: [slot, shadowBtn] };
  globalThis.document.body.children.push(host);

  assert.deepEqual(elementsInSelection(new Rectangle(0, 0, 150, 100)), [slottedBtn, shadowBtn]);
});
