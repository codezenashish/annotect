import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnotationPopover } from "../dist/AnnotationPopover.js";
import { attachInspectionSelection } from "../dist/inspectionSelection.js";

class Rectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
}

class MockElement {
  constructor(localName, rect, { children = [], attributes = [], disabled = false, styles = {} } = {}) {
    this.localName = localName;
    this.rect = rect;
    this.children = children;
    this.attributes = new Set(attributes);
    this.disabled = disabled;
    this.isConnected = true;
    this.capturedPointers = new Set();
    this.captureLog = [];
    this.releaseLog = [];
    this.styles = { visibility: "visible", position: "static", opacity: "1", display: "block", ...styles };
    for (const child of children) child.parentElement = this;
  }

  hasAttribute(name) {
    return this.attributes.has(name);
  }

  matches(selector) {
    return selector.split(", ").some((part) => {
      if (part === this.localName) return true;
      if (part.startsWith("[") && part.endsWith("]")) {
        return this.attributes.has(part.slice(1, -1)) || this.attributes.has(part);
      }
      return false;
    });
  }

  getBoundingClientRect() {
    return this.rect;
  }

  closest(selector) {
    if (selector === ":disabled") {
      for (let node = this; node; node = node.parentElement) {
        if (node.disabled) return node;
      }
      return null;
    }
    return null;
  }

  setPointerCapture(pointerId) {
    this.capturedPointers.add(pointerId);
    this.captureLog.push(pointerId);
  }

  hasPointerCapture(pointerId) {
    return this.capturedPointers.has(pointerId);
  }

  releasePointerCapture(pointerId) {
    this.capturedPointers.delete(pointerId);
    this.releaseLog.push(pointerId);
  }
}

function createMockEnvironment(context, children = []) {
  const previous = {
    Element: globalThis.Element,
    HTMLSlotElement: globalThis.HTMLSlotElement,
    DOMRect: globalThis.DOMRect,
    DOMRectReadOnly: globalThis.DOMRectReadOnly,
    document: globalThis.document,
    window: globalThis.window,
    getComputedStyle: globalThis.getComputedStyle,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };

  const listeners = new Map();
  let nextFrame = 1;
  const frames = new Map();
  const body = new MockElement("body", new Rectangle(0, 0, 800, 600), { children });
  let pointTarget = null;

  const win = {
    addEventListener(type, listener, capture = false) {
      const key = `${type}:${Boolean(capture)}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(listener);
    },
    removeEventListener(type, listener, capture = false) {
      listeners.get(`${type}:${Boolean(capture)}`)?.delete(listener);
    },
  };

  Object.assign(globalThis, {
    Element: MockElement,
    HTMLSlotElement: class {},
    DOMRect: Rectangle,
    DOMRectReadOnly: Rectangle,
    document: {
      body,
      documentElement: { clientWidth: 800, clientHeight: 600 },
      elementFromPoint: () => pointTarget,
    },
    window: win,
    getComputedStyle: (target) => target.styles,
    requestAnimationFrame: (callback) => {
      const id = nextFrame++;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => {
      frames.delete(id);
    },
  });

  context.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });

  function dispatch(type, props = {}, capture = true) {
    const event = {
      type,
      isPrimary: true,
      button: 0,
      buttons: 1,
      pointerId: 1,
      pointerType: "mouse",
      detail: 1,
      clientX: 0,
      clientY: 0,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this.propagationStopped = true;
      },
      composedPath() {
        return props.path ?? (props.target ? [props.target, body] : [body]);
      },
      ...props,
    };
    for (const listener of Array.from(listeners.get(`${type}:${Boolean(capture)}`) ?? [])) {
      listener(event);
    }
    return event;
  }

  function flushFrames() {
    const pending = Array.from(frames.entries());
    frames.clear();
    for (const [, callback] of pending) callback(0);
  }

  function activeListenerCount() {
    let total = 0;
    for (const set of listeners.values()) total += set.size;
    return total;
  }

  return {
    body,
    dispatch,
    flushFrames,
    activeListenerCount,
    setPointTarget: (target) => {
      pointTarget = target;
    },
  };
}

test("distinguishes click (< 6px) from hold-and-drag (>= 6px) with pointer capture and marquee preview", (context) => {
  const btnA = new MockElement("button", new Rectangle(30, 30, 40, 30));
  const btnB = new MockElement("button", new Rectangle(90, 30, 50, 30));
  const container = new MockElement("section", new Rectangle(20, 20, 140, 60), { children: [btnA, btnB] });
  const env = createMockEnvironment(context, [container]);

  const selections = [];
  const marquees = [];
  const detach = attachInspectionSelection(
    (selection) => selections.push(selection),
    (marquee) => marquees.push(marquee),
  );
  try {
    // Sub-threshold movement (< 6px) behaves as click, not drag.
    env.setPointTarget(btnA);
    const clickDown = env.dispatch("pointerdown", { target: btnA, clientX: 40, clientY: 40 });
    assert.equal(clickDown.defaultPrevented, true);
    assert.deepEqual(btnA.captureLog, [1]);

    env.dispatch("pointermove", { target: btnA, clientX: 43, clientY: 42 });
    env.flushFrames();
    assert.deepEqual(marquees, []);

    env.dispatch("pointerup", { target: btnA, clientX: 43, clientY: 42 });
    assert.deepEqual(btnA.releaseLog, [1]);
    assert.deepEqual(selections, []);

    const clickEvent = env.dispatch("click", { target: btnA, clientX: 43, clientY: 42 });
    assert.equal(clickEvent.defaultPrevented, true);
    assert.equal(selections.length, 1);
    assert.deepEqual(selections[0], { kind: "element", targets: [btnA] });

    // Movement >= 6px triggers marquee preview and area selection with relative geometry, consuming trailing click.
    selections.length = 0;
    marquees.length = 0;
    env.dispatch("pointerdown", { target: container, clientX: 20, clientY: 20, pointerId: 2 });
    env.dispatch("pointermove", { target: container, clientX: 160, clientY: 80, pointerId: 2 });
    env.flushFrames();

    assert.equal(marquees.length, 1);
    assert.deepEqual(
      { left: marquees[0].left, top: marquees[0].top, width: marquees[0].width, height: marquees[0].height },
      { left: 20, top: 20, width: 140, height: 60 },
    );

    env.dispatch("pointerup", { target: container, clientX: 160, clientY: 80, pointerId: 2 });
    assert.deepEqual(container.releaseLog, [2]);
    assert.equal(marquees.at(-1), null);
    assert.deepEqual(selections, [
      {
        kind: "area",
        targets: [btnA, btnB],
        relativeRects: [
          { x: 10, y: 10, width: 40, height: 30 },
          { x: 70, y: 10, width: 50, height: 30 },
        ],
      },
    ]);

    // Trailing click emitted by the browser right after drag is consumed without opening an element annotation.
    const trailingClick = env.dispatch("click", { target: btnB, clientX: 160, clientY: 80 });
    assert.equal(trailingClick.defaultPrevented, true);
    assert.equal(selections.length, 1);
  } finally {
    detach();
  }
});

test("selects disabled target on pointerup without requiring a browser click event", (context) => {
  const disabledBtn = new MockElement("button", new Rectangle(20, 20, 60, 30), { disabled: true });
  const env = createMockEnvironment(context, [disabledBtn]);
  env.setPointTarget(disabledBtn);

  const selections = [];
  const detach = attachInspectionSelection(
    (selection) => selections.push(selection),
    () => {},
  );
  try {
    env.dispatch("pointerdown", { target: disabledBtn, clientX: 30, clientY: 30 });
    env.dispatch("pointerup", { target: disabledBtn, clientX: 31, clientY: 31 });

    assert.deepEqual(selections, [{ kind: "element", targets: [disabledBtn] }]);
  } finally {
    detach();
  }
});

test("cancels active drag cleanly on Escape, blur, lostpointercapture, pointercancel, and released mouse button", (context) => {
  const card = new MockElement("section", new Rectangle(20, 20, 120, 80), {
    children: [new MockElement("button", new Rectangle(30, 30, 40, 30))],
  });
  const env = createMockEnvironment(context, [card]);

  const selections = [];
  const marquees = [];
  const detach = attachInspectionSelection(
    (selection) => selections.push(selection),
    (marquee) => marquees.push(marquee),
  );
  try {
    // 1. Escape cancels active drag and suppresses trailing pointerup/click.
    env.dispatch("pointerdown", { target: card, clientX: 20, clientY: 20, pointerId: 10 });
    env.dispatch("pointermove", { target: card, clientX: 100, clientY: 80, pointerId: 10 });
    env.flushFrames();
    const esc = env.dispatch("keydown", { key: "Escape", target: card });
    assert.equal(esc.defaultPrevented, true);
    assert.equal(marquees.at(-1), null);
    assert.equal(card.hasPointerCapture(10), false);
    env.dispatch("pointerup", { target: card, clientX: 100, clientY: 80, pointerId: 10 });
    env.dispatch("click", { target: card, clientX: 100, clientY: 80 });
    assert.equal(selections.length, 0);

    // 2. Window blur cancels active drag.
    env.dispatch("pointerdown", { target: card, clientX: 20, clientY: 20, pointerId: 11 });
    env.dispatch("pointermove", { target: card, clientX: 100, clientY: 80, pointerId: 11 });
    env.flushFrames();
    env.dispatch("blur", { target: card }, false);
    assert.equal(marquees.at(-1), null);
    assert.equal(card.hasPointerCapture(11), false);
    env.dispatch("pointerup", { target: card, clientX: 100, clientY: 80, pointerId: 11 });
    assert.equal(selections.length, 0);

    // 3. lostpointercapture cancels active drag.
    env.dispatch("pointerdown", { target: card, clientX: 20, clientY: 20, pointerId: 12 });
    env.dispatch("pointermove", { target: card, clientX: 100, clientY: 80, pointerId: 12 });
    env.flushFrames();
    env.dispatch("lostpointercapture", { target: card, pointerId: 12 });
    assert.equal(marquees.at(-1), null);
    env.dispatch("pointerup", { target: card, clientX: 100, clientY: 80, pointerId: 12 });
    assert.equal(selections.length, 0);

    // 4. pointercancel cancels active drag.
    env.dispatch("pointerdown", { target: card, clientX: 20, clientY: 20, pointerId: 13 });
    env.dispatch("pointermove", { target: card, clientX: 100, clientY: 80, pointerId: 13 });
    env.flushFrames();
    env.dispatch("pointercancel", { target: card, pointerId: 13 });
    assert.equal(marquees.at(-1), null);
    env.dispatch("pointerup", { target: card, clientX: 100, clientY: 80, pointerId: 13 });
    assert.equal(selections.length, 0);

    // 5. Mouse button already released (buttons === 0) during move cancels drag.
    env.dispatch("pointerdown", { target: card, clientX: 20, clientY: 20, pointerId: 14 });
    env.dispatch("pointermove", { target: card, clientX: 100, clientY: 80, pointerId: 14, buttons: 0 });
    env.flushFrames();
    assert.equal(marquees.at(-1), null);
    assert.equal(selections.length, 0);
  } finally {
    detach();
  }
});

test("suppresses text selection and host clicks only on host targets during inspection and cleans up on exit", (context) => {
  const hostBtn = new MockElement("button", new Rectangle(20, 20, 80, 30));
  const annotectInput = new MockElement("textarea", new Rectangle(10, 10, 100, 50), {
    attributes: ["data-annotect-ui"],
  });
  const env = createMockEnvironment(context, [hostBtn, annotectInput]);

  const detach = attachInspectionSelection(() => {}, () => {});
  assert.ok(env.activeListenerCount() > 0);

  // Inside Annotect UI: host suppression does not block pointer, click, or text selection.
  const uiDown = env.dispatch("pointerdown", { target: annotectInput, clientX: 20, clientY: 20 });
  const uiSelect = env.dispatch("selectstart", { target: annotectInput });
  const uiClick = env.dispatch("click", { target: annotectInput, clientX: 20, clientY: 20 });
  assert.equal(uiDown.defaultPrevented, false);
  assert.equal(uiSelect.defaultPrevented, false);
  assert.equal(uiClick.defaultPrevented, false);

  // On host page during active gesture: selectstart, dragstart, contextmenu, auxclick, dblclick are suppressed.
  env.dispatch("pointerdown", { target: hostBtn, clientX: 25, clientY: 25 });
  assert.equal(env.dispatch("selectstart", { target: hostBtn }).defaultPrevented, true);
  assert.equal(env.dispatch("dragstart", { target: hostBtn }).defaultPrevented, true);
  assert.equal(env.dispatch("contextmenu", { target: hostBtn }).defaultPrevented, true);
  assert.equal(env.dispatch("auxclick", { target: hostBtn }).defaultPrevented, true);
  assert.equal(env.dispatch("dblclick", { target: hostBtn }).defaultPrevented, true);

  // Exiting inspection removes all listeners and restores normal host interaction.
  detach();
  assert.equal(env.activeListenerCount(), 0);
  assert.equal(env.dispatch("pointerdown", { target: hostBtn, clientX: 25, clientY: 25 }).defaultPrevented, false);
  assert.equal(env.dispatch("selectstart", { target: hostBtn }).defaultPrevented, false);
  assert.equal(env.dispatch("click", { target: hostBtn, clientX: 25, clientY: 25 }).defaultPrevented, false);
});

test("AnnotationPopover renders group member list and optional group name input for area selections", () => {
  const markup = renderToStaticMarkup(
    createElement(AnnotationPopover, {
      label: "2 elements",
      members: ["button#save", "button#cancel"],
      dimensions: { width: 180, height: 44 },
      initialComment: "Align button row",
      initialGroupName: "Toolbar actions",
      onSave: () => {},
      onCancel: () => {},
    }),
  );

  assert.match(markup, /class="pp-annotation-members"/);
  assert.match(markup, /button#save/);
  assert.match(markup, /button#cancel/);
  assert.match(markup, /aria-label="Group name \(optional\)"/);
  assert.match(markup, /value="Toolbar actions"/);
});
