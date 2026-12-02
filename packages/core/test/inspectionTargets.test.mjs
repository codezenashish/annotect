import assert from "node:assert/strict";
import test from "node:test";
import { inspectionTargetAtPoint, inspectionTargetFromEvent, navigateInspectionTarget } from "../dist/index.js";

class TestElement {
  constructor(localName, { visible = true, overlay = false, children = [] } = {}) {
    Object.assign(this, { localName, visible, overlay, children, isConnected: true });
    for (const child of children) child.parentElement = this;
  }

  getRootNode() { return this.root ?? this.parentElement?.getRootNode() ?? document; }
  getBoundingClientRect() { return { width: this.visible ? 100 : 0, height: this.visible ? 25 : 0 }; }
  hasAttribute(attribute) { return this.overlay && attribute === "data-annotect-ui"; }
}

class TestShadowRoot {
  constructor(host, children, hit) {
    Object.assign(this, { host, children });
    if (hit) this.elementFromPoint = () => hit;
    for (const child of children) child.root = this;
    host.shadowRoot = this;
  }
}

function installPage(context, children, hit) {
  const body = new TestElement("body", { children });
  const html = new TestElement("html", { children: [body] });
  const browserGlobals = {
    Element: TestElement,
    ShadowRoot: TestShadowRoot,
    getComputedStyle: () => ({ visibility: "visible", display: "block" }),
    document: { body, documentElement: html, elementFromPoint: () => hit },
  };
  Object.assign(globalThis, browserGlobals);
  context.after(() => {
    for (const name of Object.keys(browserGlobals)) delete globalThis[name];
  });
}

test("hit testing descends open roots and falls back to the composed event path", (context) => {
  const icon = new TestElement("svg");
  const button = new TestElement("button", { children: [icon] });
  const innerHost = new TestElement("inner-host");
  new TestShadowRoot(innerHost, [button], icon);
  const outerHost = new TestElement("outer-host");
  const outerRoot = new TestShadowRoot(outerHost, [innerHost], innerHost);
  installPage(context, [outerHost], outerHost);

  assert.equal(inspectionTargetAtPoint(20, 20), icon);
  delete outerRoot.elementFromPoint;
  const eventTarget = inspectionTargetFromEvent({ composedPath: () => [icon, button, innerHost, outerHost] });
  assert.equal(inspectionTargetAtPoint(20, 20, eventTarget), icon);
  outerHost.overlay = true;
  assert.equal(inspectionTargetAtPoint(20, 20, icon), null);
  assert.equal(inspectionTargetFromEvent({ composedPath: () => [icon, button, innerHost, outerHost] }), null);
});

test("keyboard navigation crosses open roots and skips hidden siblings and Annotect controls", (context) => {
  const first = new TestElement("button");
  const hidden = new TestElement("span", { visible: false });
  const next = new TestElement("button");
  const host = new TestElement("custom-element");
  new TestShadowRoot(host, [first, hidden, next]);
  installPage(context, [new TestElement("div", { overlay: true }), host], host);

  assert.equal(navigateInspectionTarget(), host);
  assert.equal(navigateInspectionTarget(host, "child"), first);
  assert.equal(navigateInspectionTarget(first, "next"), next);
  assert.equal(navigateInspectionTarget(next, "previous"), first);
  assert.equal(navigateInspectionTarget(next, "parent"), host);
});
