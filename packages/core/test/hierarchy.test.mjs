import assert from "node:assert/strict";
import test from "node:test";
import {
  captureElementHierarchy,
  createLiveElementRegistry,
} from "../dist/index.js";

function createElement(
  localName,
  { id = "", className = "", attributes = {}, children = [], shadowRoot = null, assignedSlot = null } = {},
) {
  const allAttributes = { ...(className ? { class: className } : {}), ...attributes };
  const classList = className ? className.trim().split(/\s+/).filter(Boolean) : [];
  const node = {
    localName,
    id,
    classList,
    children,
    shadowRoot,
    assignedSlot,
    isConnected: true,
    parentElement: null,
    ownerDocument: null,
    hasAttribute: (name) => Object.hasOwn(allAttributes, name),
    getAttribute: (name) => (Object.hasOwn(allAttributes, name) ? allAttributes[name] : null),
    matches: (selector) =>
      selector.split(", ").some((part) => {
        if (part === localName) return true;
        if (part.startsWith("[") && part.endsWith("]")) {
          return Object.hasOwn(allAttributes, part.slice(1, -1));
        }
        return false;
      }),
    getRootNode() {
      let current = node;
      while (current.parentElement) current = current.parentElement;
      return current._root ?? globalThis.document ?? current;
    },
  };
  for (const child of children) child.parentElement = node;
  return node;
}

function installDom(context, rootChildren) {
  const body = createElement("body", { children: rootChildren });
  const html = createElement("html", { children: [body] });
  const doc = { body, documentElement: html, querySelectorAll: () => [] };
  const setDoc = (node) => {
    node.ownerDocument = doc;
    for (const child of node.children ?? []) setDoc(child);
    if (node.shadowRoot) {
      for (const child of node.shadowRoot.children ?? []) setDoc(child);
    }
  };
  setDoc(html);

  const globals = {
    document: doc,
    ShadowRoot: class TestShadowRoot {
      constructor(host, children) {
        this.host = host;
        this.children = children;
        host.shadowRoot = this;
        for (const child of children) child._root = this;
      }
    },
  };
  Object.assign(globalThis, globals);
  context.after(() => {
    for (const key of Object.keys(globals)) delete globalThis[key];
  });
  return { doc, body, ShadowRootClass: globals.ShadowRoot };
}

test("captures DOM ancestor/child context, excludes Annotect/scripts, and marks unknown component names explicitly", (context) => {
  const icon = createElement("svg", { className: "icon" });
  const textSpan = createElement("span", { className: "label" });
  const hiddenScript = createElement("script");
  const button = createElement("button", {
    id: "submit-btn",
    className: "primary",
    children: [icon, textSpan, hiddenScript],
  });
  const annotectOverlay = createElement("div", { attributes: { "data-annotect-ui": "" } });
  const card = createElement("section", { className: "card", children: [button, annotectOverlay] });
  const main = createElement("main", { children: [card] });

  installDom(context, [main]);
  const registry = createLiveElementRegistry();

  const snapshot = captureElementHierarchy(button, { liveElements: registry });
  assert.deepEqual(
    snapshot.ancestors.map((node) => node.label),
    ["body", "main", "section.card"],
  );
  assert.equal(snapshot.target.label, "button#submit-btn");
  assert.equal(snapshot.target.childCount, 2);
  assert.deepEqual(
    snapshot.target.children.map((node) => node.label),
    ["svg.icon", "span.label"],
  );

  // Unknown component names are explicitly marked unknown without guessing from class/tag names.
  assert.deepEqual(snapshot.componentHierarchy, {
    current: { name: null, status: "unknown", source: "none" },
    ancestors: [],
    truncatedAncestors: false,
  });
  assert.equal(snapshot.target.component.status, "unknown");
  assert.equal(snapshot.target.component.name, null);

  // Parent and child nodes resolve back to live DOM elements through WeakRef registry.
  const parentRef = snapshot.ancestors[snapshot.ancestors.length - 1];
  const childRef = snapshot.target.children[0];
  assert.equal(registry.resolve(parentRef), card);
  assert.equal(registry.resolve(childRef), icon);

  // Snapshot is plain JSON-serializable without DOM references.
  const roundtrip = JSON.parse(JSON.stringify(snapshot));
  assert.equal(roundtrip.target.label, "button#submit-btn");

  registry.dispose();
});

test("uses reliable adapter metadata when available and isolates DOM structure from component hierarchy", (context) => {
  const label = createElement("span");
  const button = createElement("button", { className: "cta", children: [label] });
  const wrapper = createElement("div", { className: "wrapper", children: [button] });
  const secretInput = createElement("input", { id: "api-key", className: "secret" });
  const form = createElement("form", { children: [wrapper, secretInput] });

  installDom(context, [form]);

  const adapter = {
    resolveElementComponent(element) {
      if (element === button) {
        return {
          name: "PrimaryButton",
          framework: "react",
          ancestors: [
            { name: "CheckoutForm", framework: "react" },
            { name: "   ", framework: "react" }, // blank name stays explicitly unknown
          ],
        };
      }
      if (element === wrapper) {
        return null;
      }
      return undefined;
    },
  };

  const snapshot = captureElementHierarchy(button, { adapter });
  assert.deepEqual(
    snapshot.ancestors.map((node) => node.label),
    ["body", "form", "div.wrapper"],
  );
  assert.equal(snapshot.componentHierarchy.current.name, "PrimaryButton");
  assert.equal(snapshot.componentHierarchy.current.framework, "react");
  assert.equal(snapshot.componentHierarchy.current.status, "resolved");
  assert.deepEqual(snapshot.componentHierarchy.ancestors, [
    { name: "CheckoutForm", status: "resolved", framework: "react", source: "adapter" },
    { name: null, status: "unknown", source: "none" },
  ]);

  // Faulty adapters do not crash hierarchy capture and fall back to unknown.
  const failingSnapshot = captureElementHierarchy(secretInput, {
    adapter: {
      resolveElementComponent() {
        throw new Error("Adapter failure");
      },
    },
  });
  assert.equal(failingSnapshot.componentHierarchy.current.status, "unknown");
  assert.equal(failingSnapshot.target.id, undefined);
  assert.equal(failingSnapshot.target.className, undefined);
});

test("bounds large ancestor chains, wide child lists, deep subtrees, and open shadow hosts", (context) => {
  const manyItems = Array.from({ length: 120 }, (_, index) =>
    createElement("li", { id: `item-${index}`, children: [createElement("span")] }),
  );
  const list = createElement("ul", { id: "big-list", children: manyItems });

  let deepCursor = list;
  for (let depth = 0; depth < 25; depth++) {
    deepCursor = createElement("div", { className: `level-${depth}`, children: [deepCursor] });
  }
  const { ShadowRootClass } = installDom(context, [deepCursor]);

  const shadowHost = createElement("widget-box");
  const shadowInner = createElement("button", { id: "shadow-btn" });
  new ShadowRootClass(shadowHost, [shadowInner]);
  manyItems[0].children.push(shadowHost);
  shadowHost.parentElement = manyItems[0];

  const bounded = captureElementHierarchy(list, {
    maxAncestors: 5,
    maxChildren: 10,
    maxChildDepth: 2,
    maxNodes: 20,
  });

  assert.equal(bounded.ancestors.length, 5);
  assert.equal(bounded.ancestorsTruncated, true);
  assert.equal(bounded.target.childCount, 120);
  assert.ok(bounded.target.children.length > 0 && bounded.target.children.length <= 10);
  assert.equal(bounded.target.truncatedChildren, true);
  assert.equal(bounded.truncatedTree, true);
  assert.ok(bounded.totalCapturedNodes <= 20);

  // Traversing from inside an open shadow root captures the shadow host as parent.
  const shadowSnapshot = captureElementHierarchy(shadowInner);
  assert.equal(shadowSnapshot.ancestors[shadowSnapshot.ancestors.length - 1].label, "widget-box");
  assert.equal(shadowSnapshot.ancestors[shadowSnapshot.ancestors.length - 1].isShadowHost, true);
});
