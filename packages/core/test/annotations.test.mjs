import assert from "node:assert/strict";
import test from "node:test";
import {
  ANNOTATION_SCHEMA_VERSION,
  createAnnotationStore,
  createElementLocator,
  createLiveElementRegistry,
  parseSerializedAnnotations,
  resolveAnnotationTargetState,
  resolveElementLocator,
} from "../dist/index.js";

function createMockElement(
  localName,
  { id = "", attributes = {}, children = [], shadowRoot = null, isConnected = true, ownerDocument = null } = {},
) {
  const element = {
    localName,
    id,
    children,
    shadowRoot,
    isConnected,
    parentElement: null,
    ownerDocument,
    matches(selector) {
      return selector.split(", ").some((part) => {
        if (part === localName) return true;
        if (part.startsWith("[") && part.endsWith("]")) {
          const attr = part.slice(1, -1);
          return Object.hasOwn(attributes, attr);
        }
        return false;
      });
    },
    getAttribute(name) {
      return Object.hasOwn(attributes, name) ? attributes[name] : null;
    },
    getRootNode() {
      let current = element;
      while (current.parentElement) current = current.parentElement;
      return current._root ?? element.ownerDocument ?? element;
    },
  };
  for (const child of children) {
    child.parentElement = element;
    if (ownerDocument && !child.ownerDocument) child.ownerDocument = ownerDocument;
  }
  return element;
}

function makeRef(key, label = "button.primary") {
  return {
    refKey: key,
    label,
    locator: { selector: `button.${key}`, tagName: "button" },
  };
}

test("creates serializable annotations with stable IDs, timestamps, group support, and immutability", () => {
  let time = 1000;
  let seq = 1;
  const store = createAnnotationStore({
    createId: () => `ann-${seq++}`,
    now: () => (time += 100),
  });

  const first = store.add({
    kind: "element",
    comment: "  Tighten button padding  ",
    priority: "medium",
    elements: [makeRef("el-1", "button#save")],
  });

  const group = store.add({
    kind: "area",
    comment: "Align header actions",
    groupName: "  Header bar  ",
    priority: "high",
    elements: [
      { ...makeRef("el-2", "button.edit"), relativeRect: { x: 0, y: 0, width: 40, height: 24 } },
      { ...makeRef("el-3", "button.delete"), relativeRect: { x: 48, y: 0, width: 40, height: 24 } },
    ],
  });

  assert.equal(first.id, "ann-1");
  assert.equal(first.number, 1);
  assert.equal(first.comment, "Tighten button padding");
  assert.equal(first.createdAt, 1100);
  assert.equal(first.updatedAt, 1100);

  assert.equal(group.id, "ann-2");
  assert.equal(group.number, 2);
  assert.equal(group.kind, "area");
  assert.equal(group.groupName, "Header bar");
  assert.equal(group.elements.length, 2);
  assert.equal(group.createdAt, 1200);
  assert.equal(store.getCount(), 2);

  // Serialization roundtrip preserves exact model without DOM nodes.
  const jsonRoundtrip = JSON.parse(JSON.stringify(store.serialize()));
  assert.equal(jsonRoundtrip.version, ANNOTATION_SCHEMA_VERSION);
  const parsed = parseSerializedAnnotations(jsonRoundtrip);
  assert.equal(parsed.annotations.length, 2);
  assert.deepEqual(parsed.annotations[1], group);

  // Stored records are frozen and cannot be mutated externally.
  assert.throws(() => {
    first.comment = "mutated";
  }, TypeError);
});

test("rejects empty comments and invalid serialized payloads", () => {
  const store = createAnnotationStore();
  assert.throws(() => store.add({ kind: "element", comment: "   \n ", elements: [makeRef("el-1")] }));
  assert.throws(() => store.add({ kind: "element", comment: "Valid", elements: [] }));

  const saved = store.add({ kind: "element", comment: "Initial", elements: [makeRef("el-1")] });
  assert.throws(() => store.update(saved.id, { comment: "  " }));

  assert.throws(() => parseSerializedAnnotations({ version: 99, annotations: [] }));
  assert.throws(() =>
    parseSerializedAnnotations({
      version: 1,
      annotations: [
        { ...saved, id: "dup", number: 1 },
        { ...saved, id: "dup", number: 2 },
      ],
    }),
  );
});

test("adding, editing, deleting, and undoing one annotation never mutates unrelated records", () => {
  let time = 500;
  let seq = 1;
  const store = createAnnotationStore({
    createId: () => `id-${seq++}`,
    now: () => (time += 50),
  });

  const recA = store.add({ kind: "element", comment: "Comment A", elements: [makeRef("el-a")] });
  const recB = store.add({ kind: "element", comment: "Comment B", elements: [makeRef("el-b")] });
  const recC = store.add({ kind: "element", comment: "Comment C", elements: [makeRef("el-c")] });

  // Edit B -> A and C keep exact object identity and fields.
  const editedB = store.update(recB.id, { comment: "Updated B", priority: "low" });
  assert.ok(editedB);
  assert.equal(editedB.id, recB.id);
  assert.equal(editedB.number, recB.number);
  assert.equal(editedB.createdAt, recB.createdAt);
  assert.ok(editedB.updatedAt > recB.updatedAt);

  let current = store.getAnnotations();
  assert.strictEqual(current[0], recA);
  assert.strictEqual(current[2], recC);
  assert.equal(current[1].comment, "Updated B");

  // No-op update does not mutate updatedAt or push undo history.
  const noOp = store.update(recB.id, { comment: "Updated B", priority: "low" });
  assert.strictEqual(noOp, editedB);

  // Undo edit B -> restores original B without touching A or C.
  const undoEdit = store.undo();
  assert.deepEqual(undoEdit, { type: "update", affectedIds: [recB.id] });
  current = store.getAnnotations();
  assert.strictEqual(current[0], recA);
  assert.strictEqual(current[1], recB);
  assert.strictEqual(current[2], recC);
  assert.equal(store.canRedo(), true);

  // Redo edit B.
  store.redo();
  assert.equal(store.getAnnotation(recB.id)?.comment, "Updated B");

  // Delete A -> B and C remain intact with original numbers (2, 3).
  assert.equal(store.remove(recA.id), true);
  assert.equal(store.remove("non-existent"), false);
  current = store.getAnnotations();
  assert.equal(current.length, 2);
  assert.strictEqual(current[1], recC);
  assert.equal(current[0].number, 2);
  assert.equal(current[1].number, 3);

  // Undo delete A -> restores A at index 0 with original ID, number, and timestamps.
  store.undo();
  current = store.getAnnotations();
  assert.equal(current.length, 3);
  assert.strictEqual(current[0], recA);
  assert.strictEqual(current[2], recC);

  // Creating a new record while B's edit or future deletion is in history never collides on marker numbers.
  store.remove(recA.id);
  const recD = store.add({ kind: "element", comment: "Comment D", elements: [makeRef("el-d")] });
  assert.equal(recD.number, 4);
  assert.equal(store.canRedo(), false);
});

test("bulk delete removes multiple annotations atomically and supports single-step undo/redo", () => {
  let seq = 1;
  const store = createAnnotationStore({ createId: () => `item-${seq++}` });
  const a = store.add({ kind: "element", comment: "One", elements: [makeRef("el-1")] });
  const b = store.add({ kind: "element", comment: "Two", elements: [makeRef("el-2")] });
  const c = store.add({ kind: "element", comment: "Three", elements: [makeRef("el-3")] });

  const removed = store.removeMany([c.id, a.id, a.id, "missing"]);
  assert.deepEqual(removed.map((item) => item.id), [a.id, c.id]);
  assert.equal(store.getCount(), 1);
  assert.strictEqual(store.getAnnotations()[0], b);

  const undoResult = store.undo();
  assert.deepEqual(undoResult, { type: "delete", affectedIds: [a.id, c.id] });
  assert.deepEqual(store.getAnnotations().map((item) => item.id), [a.id, b.id, c.id]);
  assert.strictEqual(store.getAnnotations()[1], b);

  const redoResult = store.redo();
  assert.deepEqual(redoResult, { type: "delete", affectedIds: [a.id, c.id] });
  assert.deepEqual(store.getAnnotations().map((item) => item.id), [b.id]);
});

test("bounds undo history to maxHistory", () => {
  let seq = 1;
  const store = createAnnotationStore({ maxHistory: 2, createId: () => `h-${seq++}` });
  store.add({ kind: "element", comment: "First", elements: [makeRef("el-1")] });
  store.add({ kind: "element", comment: "Second", elements: [makeRef("el-2")] });
  store.add({ kind: "element", comment: "Third", elements: [makeRef("el-3")] });

  assert.ok(store.undo());
  assert.ok(store.undo());
  assert.equal(store.undo(), null);
  assert.equal(store.getCount(), 1);
});

test("live element registry tracks connected nodes without retaining detached elements and resolves locators", (context) => {
  const button = createMockElement("button", { id: "primary-btn" });
  const privateInput = createMockElement("input", { id: "secret-token" });
  const body = createMockElement("body", { children: [button, privateInput] });

  const queryMap = new Map([
    ["#primary-btn", [button]],
    ["body > button", [button]],
    ["body > input", [privateInput]],
  ]);
  const mockDocument = {
    querySelectorAll: (selector) => queryMap.get(selector) ?? [],
  };
  body.ownerDocument = mockDocument;
  button.ownerDocument = mockDocument;
  privateInput.ownerDocument = mockDocument;

  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.document;
  });

  // Private inputs never expose their id in serializable locators.
  const privateLocator = createElementLocator(privateInput);
  assert.equal(privateLocator.id, undefined);
  assert.doesNotMatch(privateLocator.selector, /secret-token/);

  const registry = createLiveElementRegistry();
  const ref = registry.createElementReference(button);
  assert.equal(ref.locator.selector, "#primary-btn");
  assert.equal(registry.resolve(ref), button);

  // Deserialized reference resolves via locator when unique and connected.
  const freshRegistry = createLiveElementRegistry();
  assert.equal(freshRegistry.resolve({ refKey: "deserialized-1", locator: ref.locator }), button);

  // Detaching the tracked node causes resolve() to return null without matching shifted siblings.
  button.isConnected = false;
  assert.equal(registry.resolve(ref), null);
  assert.equal(resolveElementLocator(ref.locator, mockDocument), null);

  registry.dispose();
  freshRegistry.dispose();
});

test("locators traverse open shadow roots and avoid ambiguous matches", (context) => {
  class TestShadowRoot {
    constructor(host, children, queryMap) {
      this.host = host;
      this.children = children;
      this.querySelectorAll = (selector) => queryMap.get(selector) ?? [];
      host.shadowRoot = this;
      for (const child of children) child._root = this;
    }
  }

  const shadowButton = createMockElement("button", { id: "inner-action" });
  const host = createMockElement("custom-card", { id: "card-1" });
  const shadowRoot = new TestShadowRoot(host, [shadowButton], new Map([["#inner-action", [shadowButton]]]));
  shadowButton.getRootNode = () => shadowRoot;

  const docQueries = new Map([["#card-1", [host]]]);
  const mockDocument = { querySelectorAll: (selector) => docQueries.get(selector) ?? [] };
  host.ownerDocument = mockDocument;
  shadowButton.ownerDocument = mockDocument;

  globalThis.ShadowRoot = TestShadowRoot;
  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.ShadowRoot;
    delete globalThis.document;
  });

  const locator = createElementLocator(shadowButton);
  assert.deepEqual(locator, {
    selector: "#inner-action",
    shadowPath: ["#card-1"],
    tagName: "button",
    id: "inner-action",
  });
  assert.equal(resolveElementLocator(locator, mockDocument), shadowButton);

  // Ambiguous matches return null rather than guessing.
  docQueries.set("#card-1", [host, createMockElement("custom-card", { id: "card-1" })]);
  assert.equal(resolveElementLocator(locator, mockDocument), null);
});

test("clear removes all annotations from exports and restores IDs, numbers, and comments on undo", () => {
  let seq = 1;
  const store = createAnnotationStore({ createId: () => `clr-${seq++}` });
  assert.deepEqual(store.clear(), []);
  assert.equal(store.canUndo(), false);

  const first = store.add({ kind: "element", comment: "First item", elements: [makeRef("el-1")] });
  const second = store.add({
    kind: "area",
    comment: "Second group",
    groupName: "Actions",
    elements: [makeRef("el-2"), makeRef("el-3")],
  });

  const cleared = store.clear();
  assert.equal(cleared.length, 2);
  assert.equal(store.getCount(), 0);
  assert.deepEqual(store.serialize().annotations, []);

  // Single undo restores all cleared records with exact original IDs, marker numbers, and comments.
  const undoResult = store.undo();
  assert.deepEqual(undoResult, { type: "delete", affectedIds: [first.id, second.id] });
  assert.equal(store.getCount(), 2);
  assert.deepEqual(
    store.serialize().annotations.map(({ id, number, comment, groupName }) => ({ id, number, comment, groupName })),
    [
      { id: "clr-1", number: 1, comment: "First item", groupName: undefined },
      { id: "clr-2", number: 2, comment: "Second group", groupName: "Actions" },
    ],
  );
});

test("resolveAnnotationTargetState reports resolved, partial, and unresolved targets without retaining detached nodes", (context) => {
  const first = createMockElement("button", { id: "btn-1" });
  const second = createMockElement("button", { id: "btn-2" });
  const body = createMockElement("body", { children: [first, second] });
  const mockDocument = {
    querySelectorAll: (selector) => {
      if (selector === "#btn-1") return [first];
      if (selector === "#btn-2") return [second];
      return [];
    },
  };
  body.ownerDocument = mockDocument;
  first.ownerDocument = mockDocument;
  second.ownerDocument = mockDocument;
  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.document;
  });

  const registry = createLiveElementRegistry();
  const groupRefs = [registry.createElementReference(first), registry.createElementReference(second)];

  let state = resolveAnnotationTargetState({ elements: groupRefs }, registry);
  assert.equal(state.status, "resolved");
  assert.equal(state.resolvedCount, 2);
  assert.deepEqual(state.missingIndices, []);

  // Detach first member -> partial resolution identifies missing index 0.
  first.isConnected = false;
  state = resolveAnnotationTargetState({ elements: groupRefs }, registry);
  assert.equal(state.status, "partial");
  assert.equal(state.resolvedCount, 1);
  assert.deepEqual(state.resolvedElements, [second]);
  assert.deepEqual(state.missingIndices, [0]);

  // Detach second member -> unresolved with zero resolved elements.
  second.isConnected = false;
  state = resolveAnnotationTargetState({ elements: groupRefs }, registry);
  assert.equal(state.status, "unresolved");
  assert.equal(state.resolvedCount, 0);
  assert.deepEqual(state.missingIndices, [0, 1]);

  registry.dispose();
});

test("per-annotation hidden visibility preserves data, serialization, and undo/redo without deleting", () => {
  let time = 2000;
  let seq = 1;
  const store = createAnnotationStore({
    createId: () => `vis-${seq++}`,
    now: () => (time += 25),
  });

  const first = store.add({ kind: "element", comment: "First", elements: [makeRef("el-1")] });
  const second = store.add({ kind: "area", comment: "Second", hidden: true, elements: [makeRef("el-2")] });

  assert.equal(first.hidden, undefined);
  assert.equal(second.hidden, true);
  assert.equal(store.getCount(), 2);

  // Hiding first annotation via update never deletes or renumbers it and is undoable.
  const hiddenFirst = store.update(first.id, { hidden: true });
  assert.equal(hiddenFirst?.hidden, true);
  assert.equal(hiddenFirst?.comment, "First");
  assert.equal(hiddenFirst?.number, 1);
  assert.equal(store.getCount(), 2);

  // Serialization roundtrip preserves hidden flag and rejects invalid non-boolean values.
  const roundtrip = parseSerializedAnnotations(JSON.parse(JSON.stringify(store.serialize())));
  assert.equal(roundtrip.annotations[0].hidden, true);
  assert.equal(roundtrip.annotations[1].hidden, true);
  assert.throws(() =>
    parseSerializedAnnotations({
      version: ANNOTATION_SCHEMA_VERSION,
      annotations: [{ ...first, hidden: "yes" }],
    }),
  );
  assert.throws(() => store.update(first.id, { hidden: "yes" }));

  // showAll restores visibility for all hidden annotations in a single undoable command.
  const restored = store.showAll();
  assert.equal(restored.length, 2);
  assert.equal(store.getAnnotation(first.id)?.hidden, undefined);
  assert.equal(store.getAnnotation(second.id)?.hidden, undefined);
  assert.deepEqual(store.showAll(), []);

  // Undo showAll restores hidden flags for both records at once.
  const undoShowAll = store.undo();
  assert.deepEqual(undoShowAll, { type: "update", affectedIds: [first.id, second.id] });
  assert.equal(store.getAnnotation(first.id)?.hidden, true);
  assert.equal(store.getAnnotation(second.id)?.hidden, true);

  store.redo();
  assert.equal(store.getAnnotation(first.id)?.hidden, undefined);
  assert.equal(store.getAnnotation(second.id)?.hidden, undefined);
});

test("LiveElementRegistry tracks disposed state and does not retain or resolve after dispose", () => {
  const registry = createLiveElementRegistry();
  assert.equal(registry.isDisposed(), false);

  const button = {
    localName: "button",
    id: "save-btn",
    isConnected: true,
    parentElement: null,
    children: [],
    matches: () => false,
    getAttribute: () => null,
    getRootNode: () => button,
  };
  const ref = registry.createElementReference(button);
  assert.equal(registry.resolve(ref), button);

  registry.dispose();
  assert.equal(registry.isDisposed(), true);
  assert.equal(registry.resolve(ref), null);
  assert.deepEqual(registry.resolveAll([ref]), []);
  assert.equal(registry.pruneDisconnected(), 0);
});

test("BUG-05: seeded and unique refKeys prevent restored el-1 from resolving to a newly registered unrelated element", (context) => {
  const newButton = createMockElement("button", {
    attributes: { class: "new-cta" },
  });
  newButton.textContent = "New button";
  const body = createMockElement("body", { children: [newButton] });
  const mockDocument = {
    querySelectorAll: (selector) => (selector === "main > button.old-cta" ? [] : [newButton]),
  };
  body.ownerDocument = mockDocument;
  newButton.ownerDocument = mockDocument;
  globalThis.document = mockDocument;
  context.after(() => {
    delete globalThis.document;
  });

  const restoredAnnotation = {
    id: "restored-1",
    number: 1,
    kind: "element",
    comment: "Old button comment",
    elements: [
      {
        refKey: "el-1",
        label: "button.old-cta",
        locator: { selector: "main > button.old-cta", tagName: "button" },
        snapshot: {
          htmlTagName: "button",
          cssClassName: "old-cta",
          textContent: "Old CTA",
          boundingRect: { x: 0, y: 0, width: 80, height: 32 },
          computedStyles: {},
        },
      },
    ],
    createdAt: 1000,
    updatedAt: 1000,
  };

  // Seeded registry reserves "el-1" and generates non-colliding instance-scoped keys.
  const registry = createLiveElementRegistry({ initialAnnotations: [restoredAnnotation] });
  const newRef = registry.createElementReference(newButton);
  assert.notEqual(newRef.refKey, "el-1");
  assert.equal(registry.resolve(newRef), newButton);
  assert.equal(registry.resolve(restoredAnnotation.elements[0]), null);
  registry.dispose();

  // Even under an adversarial createKey returning "el-1", seeded registry rejects the collision.
  const seededAdversarial = createLiveElementRegistry({
    initialAnnotations: [restoredAnnotation],
    createKey: () => "el-1",
  });
  const nonCollidingRef = seededAdversarial.createElementReference(newButton);
  assert.notEqual(nonCollidingRef.refKey, "el-1");
  assert.equal(seededAdversarial.resolve(restoredAnnotation.elements[0]), null);
  assert.equal(seededAdversarial.resolve(nonCollidingRef), newButton);
  seededAdversarial.dispose();

  // Even if an unseeded registry already assigned "el-1" to newButton, resolve() checks locator/fingerprint compatibility
  // and neither hijacks newButton for restoredAnnotation nor poisons detachedKeys for newButton.
  const unseededColliding = createLiveElementRegistry({ createKey: () => "el-1" });
  const liveRef = unseededColliding.createElementReference(newButton);
  assert.equal(liveRef.refKey, "el-1");
  assert.equal(unseededColliding.resolve(restoredAnnotation.elements[0]), null);
  assert.equal(unseededColliding.resolve(liveRef), newButton);
  unseededColliding.dispose();

  // Two fresh registries without custom createKey produce distinct instance-tagged keys.
  const regA = createLiveElementRegistry();
  const regB = createLiveElementRegistry();
  assert.notEqual(regA.register(newButton), regB.register(newButton));
  regA.dispose();
  regB.dispose();
});

test("parseSerializedAnnotations validates snapshot geometry and styles defensively", () => {
  const validStore = createAnnotationStore();
  const saved = validStore.add({
    kind: "element",
    comment: "Valid",
    elements: [
      {
        refKey: "el-valid",
        label: "button",
        locator: { selector: "button", tagName: "button" },
        snapshot: {
          htmlTagName: "button",
          boundingRect: { x: 1, y: 2, width: 100, height: 32 },
          computedStyles: { color: "rgb(0, 0, 0)" },
        },
      },
    ],
  });

  // Omitted boundingRect degrades safely to zero rect without throwing.
  const withoutRect = parseSerializedAnnotations({
    version: ANNOTATION_SCHEMA_VERSION,
    annotations: [
      {
        ...saved,
        elements: [
          {
            ...saved.elements[0],
            snapshot: { htmlTagName: "button", computedStyles: {} },
          },
        ],
      },
    ],
  });
  assert.deepEqual(withoutRect.annotations[0].elements[0].snapshot?.boundingRect, { x: 0, y: 0, width: 0, height: 0 });

  // Malformed boundingRect, non-object computedStyles, or empty htmlTagName throws cleanly.
  assert.throws(() =>
    parseSerializedAnnotations({
      version: ANNOTATION_SCHEMA_VERSION,
      annotations: [
        {
          ...saved,
          elements: [
            {
              ...saved.elements[0],
              snapshot: {
                htmlTagName: "button",
                boundingRect: { x: 0, y: 0, width: "bad", height: 10 },
                computedStyles: {},
              },
            },
          ],
        },
      ],
    }),
  );

  assert.throws(() =>
    parseSerializedAnnotations({
      version: ANNOTATION_SCHEMA_VERSION,
      annotations: [
        {
          ...saved,
          elements: [
            {
              ...saved.elements[0],
              snapshot: {
                htmlTagName: "button",
                boundingRect: { x: 0, y: 0, width: 10, height: 10 },
                computedStyles: "invalid",
              },
            },
          ],
        },
      ],
    }),
  );

  assert.throws(() =>
    parseSerializedAnnotations({
      version: ANNOTATION_SCHEMA_VERSION,
      annotations: [
        {
          ...saved,
          elements: [
            {
              ...saved.elements[0],
              snapshot: {
                htmlTagName: "",
                boundingRect: { x: 0, y: 0, width: 10, height: 10 },
                computedStyles: {},
              },
            },
          ],
        },
      ],
    }),
  );
});

test("chooses a unique test attribute over generated IDs and positional selectors", () => {
  const button = createMockElement("button", { id: ":r1:", attributes: { "data-testid": "save-action", class: "css-abcd" } });
  const duplicate = createMockElement("button", { attributes: { "data-testid": "save-action", class: "css-abcd" } });
  const section = createMockElement("section", { id: "actions", children: [button, duplicate] });
  const matches = new Map([
    ['[data-testid="save-action"]', [button]],
    ["#actions", [section]],
    ["section > button:nth-of-type(1)", [button]],
  ]);
  const ownerDocument = { querySelectorAll: (selector) => matches.get(selector) ?? [] };
  for (const element of [button, duplicate, section]) element.ownerDocument = ownerDocument;

  assert.equal(createElementLocator(button).selector, '[data-testid="save-action"]');
  matches.set('[data-testid="save-action"]', [button, duplicate]);
  assert.equal(createElementLocator(button).selector, "#actions > button:nth-of-type(1)");
});
