import assert from "node:assert/strict";
import test from "node:test";
import { createGeometryScheduler, describeElement, scrollClip, visibleBounds } from "../dist/index.js";

class Rectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
}

class TestElement {
  constructor(localName, { id = "", classList = [], rect, styles = {}, client = {}, offset = {}, attributes = [] } = {}) {
    this.localName = localName;
    this.id = id;
    this.classList = classList;
    this.rect = rect ?? new Rectangle(0, 0, 100, 100);
    this.styles = { visibility: "visible", position: "static", overflowX: "visible", overflowY: "visible", ...styles };
    this.clientLeft = client.left ?? 0;
    this.clientTop = client.top ?? 0;
    this.clientWidth = client.width ?? this.rect.width;
    this.clientHeight = client.height ?? this.rect.height;
    if (offset.width !== undefined) this.offsetWidth = offset.width;
    if (offset.height !== undefined) this.offsetHeight = offset.height;
    this.attributes = new Set(attributes);
    this.children = [];
    this.listeners = new Map();
    this.isConnected = true;
  }

  getBoundingClientRect() { return this.rect; }
  hasAttribute(name) { return this.attributes.has(name); }
  getRootNode() { return this.root ?? this.parentElement?.getRootNode() ?? document; }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
}

class TestShadowRoot {
  constructor(host, children = []) {
    this.host = host;
    this.children = children;
    this.listeners = new Map();
    host.shadowRoot = this;
    for (const child of children) child.root = this;
  }
  addEventListener(type, fn, capture) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add({ fn, capture: Boolean(capture) });
  }
  removeEventListener(type, fn) {
    const entries = this.listeners.get(type);
    if (!entries) return;
    for (const entry of Array.from(entries)) {
      if (entry.fn === fn) entries.delete(entry);
    }
  }
  dispatch(type, event = {}) {
    for (const { fn } of this.listeners.get(type) ?? []) fn(event);
  }
}

function link(parent, ...children) {
  for (const child of children) {
    child.parentElement = parent;
    parent.children.push(child);
  }
}

function installDom(context) {
  const html = new TestElement("html", { rect: new Rectangle(0, 0, 800, 600), client: { width: 800, height: 600 } });
  const body = new TestElement("body", { rect: new Rectangle(0, 0, 800, 600) });
  const head = new TestElement("head");
  link(html, head, body);

  const windowListeners = new Map();
  const viewportListeners = new Map();
  const resizeObservers = [];
  const mutationObservers = [];
  const rafQueue = [];
  let nextRafId = 1;

  const browserGlobals = {
    Element: TestElement,
    ShadowRoot: TestShadowRoot,
    DOMRect: Rectangle,
    DOMRectReadOnly: Rectangle,
    getComputedStyle: (el) => el.styles,
    document: { documentElement: html, body, head },
    window: {
      addEventListener(type, fn, opts) {
        if (!windowListeners.has(type)) windowListeners.set(type, new Set());
        windowListeners.get(type).add({ fn, capture: typeof opts === "boolean" ? opts : Boolean(opts?.capture) });
      },
      removeEventListener(type, fn) {
        const set = windowListeners.get(type);
        if (!set) return;
        for (const item of Array.from(set)) {
          if (item.fn === fn) set.delete(item);
        }
      },
      visualViewport: {
        addEventListener(type, fn) {
          if (!viewportListeners.has(type)) viewportListeners.set(type, new Set());
          viewportListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
          viewportListeners.get(type)?.delete(fn);
        },
      },
    },
    ResizeObserver: class {
      constructor(cb) {
        this.cb = cb;
        this.observed = new Set();
        resizeObservers.push(this);
      }
      observe(el) { this.observed.add(el); }
      unobserve(el) { this.observed.delete(el); }
      disconnect() { this.observed.clear(); }
      trigger(target) { this.cb([{ target }]); }
    },
    MutationObserver: class {
      constructor(cb) {
        this.cb = cb;
        this.roots = [];
        mutationObservers.push(this);
      }
      observe(root) { this.roots.push(root); }
      disconnect() { this.roots.length = 0; }
      trigger(records) { this.cb(records); }
    },
    requestAnimationFrame(fn) {
      const id = nextRafId++;
      rafQueue.push({ id, fn });
      return id;
    },
    cancelAnimationFrame(id) {
      const index = rafQueue.findIndex((item) => item.id === id);
      if (index >= 0) rafQueue.splice(index, 1);
    },
  };

  Object.assign(globalThis, browserGlobals);
  context.after(() => {
    for (const key of Object.keys(browserGlobals)) delete globalThis[key];
  });

  return {
    html,
    body,
    head,
    windowListeners,
    viewportListeners,
    resizeObservers,
    mutationObservers,
    rafQueue,
    flushRaf() {
      const items = rafQueue.splice(0, rafQueue.length);
      for (const item of items) item.fn();
    },
    emitWindow(type, event = {}) {
      for (const { fn } of windowListeners.get(type) ?? []) fn(event);
    },
    emitViewport(type) {
      for (const fn of viewportListeners.get(type) ?? []) fn();
    },
  };
}

test("scrollClip handles nested scroll containers, open shadow roots, scaled containers, and fixed containing blocks", (context) => {
  const { body } = installDom(context);

  const outerScroll = new TestElement("div", {
    rect: new Rectangle(50, 40, 400, 300),
    styles: { overflowX: "auto", overflowY: "auto" },
    client: { left: 2, top: 2, width: 380, height: 280 },
  });
  const scaledScroll = new TestElement("div", {
    rect: new Rectangle(60, 50, 100, 80),
    offset: { width: 200, height: 160 },
    client: { left: 10, top: 10, width: 180, height: 140 },
    styles: { overflowX: "hidden", overflowY: "scroll", transform: "scale(0.5)" },
  });
  const shadowHost = new TestElement("custom-panel", {
    rect: new Rectangle(60, 50, 100, 80),
  });
  const shadowScroll = new TestElement("div", {
    rect: new Rectangle(70, 60, 80, 60),
    styles: { overflowX: "hidden", overflowY: "auto" },
    client: { left: 0, top: 0, width: 70, height: 60 },
  });
  const target = new TestElement("button", {
    id: "save",
    rect: new Rectangle(65, 55, 90, 80),
  });
  link(body, outerScroll);
  link(outerScroll, scaledScroll);
  link(scaledScroll, shadowHost);
  new TestShadowRoot(shadowHost, [shadowScroll]);
  link(shadowScroll, target);

  const clip = scrollClip(target);
  assert.deepEqual(clip, { top: 60, left: 70, right: 140, bottom: 120 });
  const visible = visibleBounds(target.getBoundingClientRect(), clip);
  assert.deepEqual({ x: visible.x, y: visible.y, width: visible.width, height: visible.height }, {
    x: 70,
    y: 60,
    width: 70,
    height: 60,
  });

  // Position fixed escapes normal overflow containers unless a transformed ancestor traps it.
  const fixedFree = new TestElement("div", {
    rect: new Rectangle(10, 10, 50, 50),
    styles: { position: "fixed" },
  });
  link(outerScroll, fixedFree);
  assert.deepEqual(scrollClip(fixedFree), { top: 0, left: 0, right: 800, bottom: 600 });

  const fixedTrapped = new TestElement("div", {
    rect: new Rectangle(70, 60, 200, 200),
    styles: { position: "fixed" },
  });
  link(scaledScroll, fixedTrapped);
  assert.deepEqual(scrollClip(fixedTrapped), { top: 55, left: 65, right: 155, bottom: 125 });

  assert.equal(describeElement(target), "button#save");
  assert.equal(describeElement(new TestElement("span")), "span");
});

test("shared geometry scheduler batches updates, tracks shadow roots, avoids idle polling, and ignores Annotect mutations", (context) => {
  const dom = installDom(context);
  const scheduler = createGeometryScheduler();

  const host = new TestElement("my-widget");
  const shadowChild = new TestElement("div");
  const shadowRoot = new TestShadowRoot(host, [shadowChild]);
  const annotectOverlay = new TestElement("div", { attributes: ["data-annotect-ui"] });
  const annotectChild = new TestElement("span");
  link(annotectOverlay, annotectChild);
  link(dom.body, host, annotectOverlay);

  let hoverRuns = 0;
  let layerRuns = 0;
  const subA = scheduler.subscribe(() => { hoverRuns++; }, [shadowChild]);
  const subB = scheduler.subscribe(() => { layerRuns++; }, [host]);

  // Idle inspection schedules nothing on its own.
  assert.equal(dom.rafQueue.length, 0);
  assert.equal(hoverRuns, 0);
  assert.equal(layerRuns, 0);

  // Multiple triggers in the same frame coalesce into one rAF pass.
  dom.emitWindow("scroll", { target: dom.body });
  dom.emitWindow("resize");
  dom.emitViewport("scroll");
  shadowRoot.dispatch("scroll", { target: shadowChild });
  dom.resizeObservers[0].trigger(shadowChild);
  assert.equal(dom.rafQueue.length, 1);

  dom.flushRaf();
  assert.equal(hoverRuns, 1);
  assert.equal(layerRuns, 1);
  assert.equal(dom.rafQueue.length, 0);

  // Mutations and events inside Annotect UI do not schedule rescans.
  dom.mutationObservers[0].trigger([
    { type: "attributes", target: annotectChild, addedNodes: [], removedNodes: [] },
    { type: "childList", target: dom.body, addedNodes: [annotectOverlay], removedNodes: [] },
  ]);
  dom.emitWindow("scroll", { target: annotectChild });
  dom.resizeObservers[0].trigger(annotectOverlay);
  assert.equal(dom.rafQueue.length, 0);

  // Host mutations DO schedule one batched update.
  dom.mutationObservers[0].trigger([
    { type: "attributes", target: host, addedNodes: [], removedNodes: [] },
  ]);
  assert.equal(dom.rafQueue.length, 1);
  dom.flushRaf();
  assert.equal(hoverRuns, 2);
  assert.equal(layerRuns, 2);

  // Disposing subscriptions tears down listeners and observers cleanly.
  subA.dispose();
  assert.equal(shadowRoot.listeners.get("scroll")?.size ?? 0, 0);
  subB.dispose();
  assert.equal(dom.windowListeners.get("scroll")?.size ?? 0, 0);
  assert.equal(dom.windowListeners.get("resize")?.size ?? 0, 0);

  scheduler.dispose();
  scheduler.schedule();
  assert.equal(dom.rafQueue.length, 0);
});
